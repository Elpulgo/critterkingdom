import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, it, vi } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import type { TimeOfDay } from "../rules/critter/species";
import { Vec } from "../rules/geom/geom";
import { seededRng } from "../rules/random";
import { createSession } from "../rules/session/session";
import { parseMap } from "../rules/world/tilemap";
import {
  type BefriendView,
  createBefriender,
  type SnackChoice,
} from "./befriend";
import { loadItemCatalog } from "./itemCatalog";
import { loadSpecies } from "./speciesCatalog";
import { loadQuests } from "./talkContent";
import { createWildlife } from "./wildlife";

const TICK = 1 / 60;

/** A player so far off that no critter notices them. */
const FAR = new Vec(-100, -100);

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
const allSpecies = await loadSpecies(loader);
const itemCatalog = await loadItemCatalog(loader);
const quests = await loadQuests(loader);

afterEach(() => {
  vi.restoreAllMocks();
});

/** Stands in for the screen: remembers what the player sees and can press. */
class FakeView implements BefriendView {
  choice: SnackChoice | undefined;
  triesLeft: number | undefined;

  open(choice: SnackChoice) {
    this.choice = choice;
    this.triesLeft = choice.triesLeft;
  }
  giggle(triesLeft: number) {
    this.triesLeft = triesLeft;
  }
  close() {
    this.choice = undefined;
    this.triesLeft = undefined;
  }
}

/**
 * A new game on the meadow, where the only wild critters are of this species,
 * which likes what the shipped files say unless likes is given.
 */
function meetOnTheMeadow(
  speciesId: string,
  { timeOfDay, likes }: { timeOfDay: TimeOfDay; likes?: string },
) {
  const species = allSpecies
    .filter(({ id }) => id === speciesId)
    .map((each) => ({ ...each, likes: likes ?? each.likes }));
  const session = createSession(quests, itemCatalog);
  const wildlife = createWildlife(meadow, species, seededRng(1), {
    timeOfDay: () => timeOfDay,
  });
  wildlife.update(TICK, FAR);
  const [critter, other] = wildlife.critters();
  const view = new FakeView();
  const befriender = createBefriender({
    session,
    wildlife,
    items: itemCatalog,
    view,
  });
  return {
    session,
    wildlife,
    view,
    critter,
    other,
    meet: ({ id }: { id: number }) => befriender.meet(id),
    /** The ids of the critters with a heart over them. */
    cheered: () =>
      wildlife
        .states(1)
        .filter(({ cheered }) => cheered)
        .map(({ id }) => id),
  };
}

it("the snack that a new critter likes befriends it: its sticker is unlocked, the quest for it moves on and a heart shows for a second", () => {
  const { session, wildlife, view, critter, meet, cheered } = meetOnTheMeadow(
    "firefly",
    { timeOfDay: "night" },
  );
  session.startQuest("scared_mouse");

  meet(critter);
  expect(view.choice?.species.id).toBe("firefly");
  expect(view.choice?.snacks.map(({ id }) => id)).toEqual([
    "berry",
    "cookie",
    "nut",
  ]);
  expect(session.stickers()).toEqual([]);
  view.choice?.offer("berry");

  expect(view.choice).toBeUndefined();
  expect(session.stickers()).toEqual(["firefly"]);
  expect(session.questStep("scared_mouse")).toBe(1);
  expect(cheered()).toEqual([critter.id]);
  wildlife.update(0.9, FAR);
  expect(cheered()).toEqual([critter.id]);
  wildlife.update(0.2, FAR);
  expect(cheered()).toEqual([]);
});

it("a critter giggles at two wrong snacks and leaves the map at the third, and nothing is unlocked", () => {
  const { session, wildlife, view, critter, other, meet, cheered } =
    meetOnTheMeadow("frog", { timeOfDay: "day" });
  meet(critter);
  const offer = (snack: string) => view.choice?.offer(snack);

  expect(view.triesLeft).toBe(3);
  offer("berry");
  expect(view.triesLeft).toBe(2);
  offer("nut");
  expect(view.triesLeft).toBe(1);
  offer("berry");
  expect(view.choice).toBeUndefined();
  wildlife.update(TICK, FAR);

  const ids = wildlife.critters().map(({ id }) => id);
  expect(ids).not.toContain(critter.id);
  expect(ids).toContain(other.id);
  expect(session.stickers()).toEqual([]);
  expect(cheered()).toEqual([]);
});

it("a critter of a befriended species is befriended again without a snack, which counts for a quest accepted since and gives no second sticker", () => {
  const { session, view, critter, other, meet, cheered } = meetOnTheMeadow(
    "firefly",
    { timeOfDay: "night" },
  );
  meet(critter);
  view.choice?.offer("berry");
  session.startQuest("scared_mouse");
  expect(session.questStep("scared_mouse")).toBe(0);

  meet(other);

  expect(view.choice).toBeUndefined();
  expect(session.questStep("scared_mouse")).toBe(1);
  expect(session.stickers()).toEqual(["firefly"]);
  expect(cheered()).toEqual([critter.id, other.id]);
});

it("a second press on the liked snack does not befriend the critter twice", () => {
  const { session, view, critter, meet } = meetOnTheMeadow("firefly", {
    timeOfDay: "night",
  });
  meet(critter);
  const pressed = view.choice;
  pressed?.offer("berry");
  session.startQuest("scared_mouse");

  pressed?.offer("berry");

  expect(session.questStep("scared_mouse")).toBe(0);
});

it("a critter that likes no snack of the game opens nothing, and the game goes on", () => {
  // Stands in for the browser's console, and keeps the test's output clean.
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const { view, critter, meet } = meetOnTheMeadow("frog", {
    timeOfDay: "day",
    likes: "cake",
  });

  meet(critter);

  expect(view.choice).toBeUndefined();
  expect(String(logged.mock.calls[0][0])).toContain('"cake"');
});
