import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import { Vec } from "../rules/geom/geom";
import { MemoryStore } from "../rules/save/store";
import { createSession, restoreSession } from "../rules/session/session";
import type { StickerBook } from "../rules/ui/stickerBook";
import { parseMap } from "../rules/world/tilemap";
import type { StickerBookView } from "../ui/stickerBookView";
import { createCompanion } from "./companion";
import { loadItemCatalog } from "./itemCatalog";
import { openSaving } from "./save/saving";
import { loadSpecies } from "./speciesCatalog";
import { createStickerBook } from "./stickerBook";
import { loadQuests } from "./talkContent";

const repoFolder = fileURLToPath(new URL("../../..", import.meta.url));

const loader = createAssetLoader({
  manifest: buildManifest(collectAssets(join(repoFolder, "assets")), {
    hashed: false,
  }),
  baseUrl: repoFolder,
  // Stands in for the network: the unhashed URLs are paths in the repository.
  fetch: async (file) => new Response(await readFile(file)),
  // Stand in for the browser's image and audio decoding.
  decodeImage: async (content) => content,
  decodeAudio: async (content) => content,
  fallbacks: { image: new Blob(), audio: new ArrayBuffer() },
  strict: true,
});

const meadow = parseMap((await loader.loadMap("meadow")).map);
const species = await loadSpecies(loader);
const items = await loadItemCatalog(loader);
const quests = await loadQuests(loader);
const restore = (state: unknown) => restoreSession(quests, items, state);

const here = { map: "meadow", position: new Vec(10, 8) };

/** Stands in for the screen: remembers the book and the sticker that is open. */
class FakeView implements StickerBookView {
  readonly element = {} as HTMLElement;
  book: StickerBook | undefined;
  openSticker: string | undefined;

  open(book: StickerBook) {
    this.book = book;
    this.openSticker = undefined;
  }
  show(book: StickerBook) {
    this.book = book;
  }
  /** The ids of the stickers that are no silhouettes. */
  befriended() {
    return this.book?.entries.flatMap(({ id, unlocked }) =>
      unlocked ? [id] : [],
    );
  }
  /** The ids of the stickers with the heart of the companion. */
  hearts() {
    return this.book?.entries.flatMap(({ id, companion }) =>
      companion ? [id] : [],
    );
  }
}

/** A new game on the meadow with the shipped files, saved as in main.ts. */
function startGame() {
  const store = new MemoryStore();
  const saving = openSaving({ store, checkSession: restore });
  const session = createSession(quests, items);
  session.setSpecies(species.map(({ id }) => id));
  saving.useSession(() => session.snapshot());
  session.onSavePoint(() => saving.markDirty());
  const follower = createCompanion(session, here.position, {
    map: meadow,
    species,
  });
  const view = new FakeView();
  return {
    session,
    view,
    book: createStickerBook({ session, species, items, lang: "en", view }),
    /** Runs one tick, and returns the species that follows the player. */
    tick() {
      follower.update(here.position);
      saving.flush(here);
      return follower.state(1)?.speciesId;
    },
    savedCompanion: () =>
      restore(
        openSaving({ store, checkSession: restore }).start.session,
      ).companion(),
  };
}

it("a befriended critter shows in the book and counts, while the others stay silhouettes", () => {
  const { session, view, book } = startGame();
  book.open();
  expect(view.befriended()).toEqual([]);
  expect(view.book?.progress).toBe("0/15");

  session.befriend("snail", [], "");
  book.open();
  expect(view.befriended()).toEqual(["snail"]);
  expect(view.book?.progress).toBe("1/15");
});

it("the companion that is chosen in the book follows at once and is saved, until it is sent home, all with its sticker open", () => {
  const { session, view, book, tick, savedCompanion } = startGame();
  session.befriend("frog", [], "");
  session.befriend("snail", [], "");
  book.open();
  view.openSticker = "snail";
  expect(tick()).toBeUndefined();

  book.follow("snail");
  expect(view.hearts()).toEqual(["snail"]);
  expect(tick()).toBe("snail");
  expect(savedCompanion()).toBe("snail");

  book.stay();
  expect(view.hearts()).toEqual([]);
  expect(tick()).toBeUndefined();
  expect(savedCompanion()).toBeUndefined();

  expect(view.openSticker).toBe("snail");
});
