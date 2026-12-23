import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import { Vec } from "../rules/geom/geom";
import { type Commands, worldCommands } from "../rules/input/commands";
import type { SnackRound } from "../rules/minigame/snackRound";
import { seededRng } from "../rules/random";
import { MemoryStore } from "../rules/save/store";
import { createSession, restoreSession } from "../rules/session/session";
import type { StickerBook } from "../rules/ui/stickerBook";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import type { StickerBookView } from "../ui/stickerBookView";
import { createActors } from "./actors";
import {
  type BefriendBounceView,
  type BefriendView,
  createBefriender,
  type SnackChoice,
} from "./befriend";
import { createCompanion } from "./companion";
import { createDayNight } from "./dayNight";
import { loadItemCatalog } from "./itemCatalog";
import { openSaving } from "./save/saving";
import { sessionItems } from "./sessionItems";
import { loadSpecies } from "./speciesList";
import { createStickerBook } from "./stickerBook";
import { loadQuests } from "./talkContent";
import { createTravel } from "./travel";
import { createWildlife } from "./wildlife";

const TICK = 1 / 60;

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

const quests = await loadQuests(loader);
const itemCatalog = await loadItemCatalog(loader);
const species = await loadSpecies(loader);
const restore = (state: unknown) => restoreSession(quests, itemCatalog, state);

/** Stands in for the snack screen: remembers what the player sees and taps. */
class FakeSnackView implements BefriendView {
  choice: SnackChoice | undefined;
  triesLeft: number | undefined;
  private tapped: number | undefined;

  open(choice: SnackChoice) {
    this.choice = choice;
  }
  show({ triesLeft }: SnackRound) {
    this.triesLeft = triesLeft;
  }
  takePick() {
    const pick = this.tapped;
    this.tapped = undefined;
    return pick;
  }
  close() {
    this.choice = undefined;
  }
  tap(snackId: string) {
    this.tapped = this.choice?.snacks.findIndex(({ id }) => id === snackId);
  }
}

/** Stands in for the screen of the Sticker Book: remembers what it shows. */
class FakeBookView implements StickerBookView {
  readonly element = {} as HTMLElement;
  shown: StickerBook | undefined;

  open(book: StickerBook) {
    this.shown = book;
  }
  show(book: StickerBook) {
    this.shown = book;
  }
}

async function loadStage(mapName: string): Promise<{ map: GameMap }> {
  return { map: parseMap((await loader.loadMap(mapName)).map) };
}

/** A new game with the shipped files, on this map and connected as in main.ts. */
async function startGame(store: MemoryStore, startMap: string) {
  // With this seed a firefly is at the pond in the first night.
  const rng = seededRng(4);
  const saving = openSaving({
    store,
    mapOverride: startMap,
    checkSession: restore,
  });
  const session = createSession(quests, itemCatalog);
  session.setSpecies(species.map(({ id }) => id));
  saving.useSession(() => session.snapshot());
  session.onSavePoint(() => saving.markDirty());
  const dayNight = createDayNight();
  const snacks = new FakeSnackView();

  function visitMap(mapName: string, map: GameMap, entrance?: Vec) {
    const wildlife = createWildlife(map, species, rng, {
      timeOfDay: dayNight.now,
    });
    const befriender = createBefriender({
      session,
      wildlife,
      items: itemCatalog,
      view: snacks,
      // Stays closed: no test here meets a species that is befriended already.
      bounceView: {} as BefriendBounceView,
      rng,
    });
    const actors = createActors(map, rng, {
      entrance,
      awaitRelease: entrance !== undefined,
      items: sessionItems(session, mapName),
      wild: {
        critters: () =>
          wildlife.critters().map(({ id, wild }) => ({ id, pos: wild.pos })),
        meet: befriender.meet,
      },
      onSleep: dayNight.sleep,
    });
    const companion = createCompanion(session, actors.player.pos, {
      map,
      species,
    });
    return { mapName, map, wildlife, befriender, actors, companion };
  }
  let visit = visitMap(startMap, (await loadStage(startMap)).map);

  /** The load under way, or the last one. */
  let loading: Promise<unknown> = Promise.resolve();
  const travel = createTravel({
    load(mapName) {
      const stage = loadStage(mapName);
      loading = stage;
      return stage;
    },
    enter({ map }, mapName, spawn) {
      visit = visitMap(mapName, map, spawn);
    },
    onArrived(mapName) {
      session.enterArea(mapName);
      saving.markDirty();
    },
    setMusic() {},
    onError(error) {
      throw error;
    },
  });

  /** Runs one tick in the order of the game loop. */
  function tick(asked: Partial<Commands> = {}) {
    const { map, actors, wildlife, befriender, companion } = visit;
    const nothing = { move: new Vec(0, 0), paw: false, backpack: false };
    const commands = { ...nothing, ...asked };
    const forWorld = worldCommands(
      commands,
      befriender.isOpen() || travel.underWay(),
    );
    befriender.update(TICK, commands);
    actors.update(TICK, forWorld);
    wildlife.update(TICK, actors.player.pos);
    companion.update(actors.player.pos);
    travel.update(TICK, map, actors.player.pos);
    if (travel.underWay()) {
      actors.player.walkAlong([]);
    }
    saving.flush({ map: visit.mapName, position: visit.actors.player.pos });
  }

  return {
    session,
    dayNight,
    snacks,
    tick,
    feet: () => visit.actors.player.pos,
    follower: () => visit.companion.state(1),
    /** Taps the ground, and lets the fox walk there. */
    walkTo(point: Vec) {
      tick({ pointer: { point } });
      for (let ticks = 0; ticks < 15 / TICK; ticks++) {
        tick();
      }
    },
    /** Holds a finger on the ground until the fox comes out on this map. */
    async walkToMap(mapName: string, point: Vec) {
      for (let ticks = 0; ticks < 20 / TICK; ticks++) {
        if (visit.mapName === mapName && !travel.underWay()) {
          break;
        }
        tick({ pointer: { point } });
        await loading;
      }
      tick(); // Lets go.
      expect(visit.mapName).toBe(mapName);
    },
    /** Leads the fox to a critter with a finger, and presses paw close to it. */
    meetWithPaw(speciesId: string) {
      tick(); // Brings the critters.
      const critter = visit.wildlife
        .critters()
        .find((each) => each.species.id === speciesId);
      if (!critter) {
        throw new Error(`There is no ${speciesId} on ${visit.mapName}`);
      }
      const { wild } = critter;
      const isNear = () => visit.actors.player.pos.sub(wild.pos).len() < 1.2;
      for (let ticks = 0; ticks < 15 / TICK && !isNear(); ticks++) {
        tick({ pointer: { point: wild.pos } });
      }
      tick({ paw: true });
    },
    /** Taps a critter of this species, and walks until the fox has met it. */
    meet(speciesId: string) {
      const { wildlife, actors } = visit;
      const critter = wildlife
        .critters()
        .find((each) => each.species.id === speciesId);
      const target = actors.tapTargets.find(
        ({ id, kind }) => kind === "critter" && id === String(critter?.id),
      );
      if (!target) {
        throw new Error(`There is no ${speciesId} on ${visit.mapName}`);
      }
      tick({ pointer: { point: target.pos, target } });
      for (let ticks = 0; ticks < 15 / TICK && !snacks.choice; ticks++) {
        tick();
      }
    },
  };
}

it("after a sleep in the bed the fox finds a firefly at the pond, befriends it with a berry and has it follow from the Sticker Book, and all of it is saved", async () => {
  const store = new MemoryStore();
  const game = await startGame(store, "house");

  // To the side of the bed, and then up against it.
  game.walkTo(new Vec(2.5, 3.5));
  for (let ticks = 0; ticks < 5; ticks++) {
    game.tick({ move: new Vec(-1, 0) });
  }
  game.tick({ paw: true });
  expect(game.dayNight.now()).toBe("night");

  await game.walkToMap("village", new Vec(5.5, 9.5));
  game.meet("firefly");
  expect(game.snacks.choice?.species.id).toBe("firefly");
  game.snacks.tap("berry");
  // The tap's own tick, and the 1.5 s that the choice stays open.
  for (let ticks = 0; ticks < 91; ticks++) {
    game.tick();
  }
  expect(game.snacks.choice).toBeUndefined();

  const view = new FakeBookView();
  const book = createStickerBook({
    session: game.session,
    species,
    items: itemCatalog,
    lang: "en",
    view,
  });
  book.open();
  const befriended = view.shown?.entries.filter(({ unlocked }) => unlocked);
  expect(befriended).toMatchObject([{ name: "Firefly", companion: false }]);
  expect(game.follower()).toBeUndefined();

  book.follow("firefly");
  const metAt = game.feet();
  game.walkTo(new Vec(11.5, 12.5));
  expect(game.feet().sub(metAt).len()).toBeGreaterThan(5);
  expect(game.follower()?.speciesId).toBe("firefly");
  const { x, z } = game.follower()!.position;
  expect(game.feet().sub(new Vec(x, z)).len()).toBeLessThan(1);

  const { start } = openSaving({ store, checkSession: restore });
  expect(start.map).toBe("village");
  const saved = restore(start.session);
  expect(saved.stickers()).toEqual(["firefly"]);
  expect(saved.companion()).toBe("firefly");
});

it("the paw press that meets a critter offers it no snack, and the next one offers the snack in the middle", async () => {
  const game = await startGame(new MemoryStore(), "meadow");
  game.meetWithPaw("frog");
  expect(game.snacks.choice?.snacks.map(({ id }) => id)).toEqual([
    "berry",
    "cookie",
    "nut",
  ]);

  game.tick();
  game.tick();
  expect(game.snacks.triesLeft).toBe(3);
  expect(game.session.stickers()).toEqual([]);

  // A frog likes cookies.
  game.tick({ paw: true });
  expect(game.session.stickers()).toEqual(["frog"]);
});
