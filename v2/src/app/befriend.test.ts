import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, it, vi } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import type { TimeOfDay } from "../rules/critter/species";
import { Vec } from "../rules/geom/geom";
import type { BounceRound } from "../rules/minigame/bounceRound";
import type { SnackRound } from "../rules/minigame/snackRound";
import { seededRng } from "../rules/random";
import { createSession } from "../rules/session/session";
import { parseMap } from "../rules/world/tilemap";
import {
  type BefriendBounceView,
  type BefriendView,
  createBefriender,
  type SnackChoice,
} from "./befriend";
import { loadItemCatalog } from "./itemCatalog";
import { loadSpecies } from "./speciesList";
import { loadQuests } from "./talkContent";
import { createWildlife } from "./wildlife";

const TICK = 1 / 60;

/** At 60 ticks per second: 0.8 s of giggling, and 1.5 s until it closes. */
const GIGGLE_TICKS = 48;
const END_TICKS = 90;

/** 2.8 s in which the flowers bounce, and 0.8 s that show the wrong flower. */
const SHOWING_TICKS = 168;
const OOPS_TICKS = 48;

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

/** Stands in for the snack screen: remembers what the player sees and taps. */
class FakeView implements BefriendView {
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
    this.triesLeft = undefined;
  }
  tap(snackId: string) {
    this.tapped = this.choice?.snacks.findIndex(({ id }) => id === snackId);
  }
}

/** Stands in for the screen of Follow the Bounce, in the same way. */
class FakeBounceView implements BefriendBounceView {
  /** The species that the player plays with; undefined while it is closed. */
  playsWith: string | undefined;
  sequence: readonly number[] = [];
  private tapped: number | undefined;

  open({ species }: Pick<SnackChoice, "species">) {
    this.playsWith = species.id;
  }
  show({ sequence }: BounceRound) {
    this.sequence = sequence;
  }
  takePick() {
    const pick = this.tapped;
    this.tapped = undefined;
    return pick;
  }
  close() {
    this.playsWith = undefined;
  }
  tap(flower: number) {
    this.tapped = flower;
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
  const bounceView = new FakeBounceView();
  const befriender = createBefriender({
    session,
    wildlife,
    items: itemCatalog,
    view,
    bounceView,
    rng: seededRng(1),
  });
  /** Runs a tick in the order of the game loop, with these keys pressed. */
  function tick(pressed: { backpack?: boolean } = {}) {
    const nothing = { move: new Vec(0, 0), paw: false, backpack: false };
    befriender.update(TICK, { ...nothing, ...pressed });
    wildlife.update(TICK, FAR);
  }
  /** Runs ticks without a key pressed. */
  function wait(ticks: number) {
    for (let i = 0; i < ticks; i++) {
      tick();
    }
  }
  return {
    session,
    wildlife,
    view,
    bounceView,
    critter,
    other,
    tick,
    meet: ({ id }: { id: number }) => befriender.meet(id),
    wait,
    /** Taps a snack, and runs the tick that offers it to the critter. */
    offer(snackId: string) {
      view.tap(snackId);
      wait(1);
    },
    /** Taps these flowers, with a tick for each. */
    press(flowers: readonly number[]) {
      for (const flower of flowers) {
        bounceView.tap(flower);
        wait(1);
      }
    },
    /** The ids of the critters with a heart over them. */
    cheered: () =>
      wildlife
        .states(1)
        .filter(({ cheered }) => cheered)
        .map(({ id }) => id),
  };
}

it("the snack that a new critter likes befriends it: its sticker is unlocked and the quest for it moves on at once, and a heart shows for a second when the choice has closed", () => {
  const { session, wildlife, view, critter, meet, wait, offer, cheered } =
    meetOnTheMeadow("firefly", { timeOfDay: "night" });
  session.startQuest("scared_mouse");

  meet(critter);
  expect(view.choice?.species.id).toBe("firefly");
  expect(view.choice?.snacks.map(({ id }) => id)).toEqual([
    "berry",
    "cookie",
    "nut",
  ]);
  expect(session.stickers()).toEqual([]);
  offer("berry");

  expect(session.stickers()).toEqual(["firefly"]);
  expect(session.questStep("scared_mouse")).toBe(1);
  wait(END_TICKS - 1);
  expect(view.choice?.species.id).toBe("firefly");
  expect(cheered()).toEqual([]);

  wait(1);
  expect(view.choice).toBeUndefined();
  expect(session.stickers()).toEqual(["firefly"]);
  expect(session.questStep("scared_mouse")).toBe(1);
  expect(cheered()).toEqual([critter.id]);
  wildlife.update(0.9, FAR);
  expect(cheered()).toEqual([critter.id]);
  wildlife.update(0.2, FAR);
  expect(cheered()).toEqual([]);
});

it("a critter giggles at two wrong snacks and leaves the map at the third, once the choice has closed, and nothing is unlocked", () => {
  const {
    session,
    wildlife,
    view,
    critter,
    other,
    meet,
    wait,
    offer,
    cheered,
  } = meetOnTheMeadow("frog", { timeOfDay: "day" });
  const onTheMap = () => wildlife.critters().map(({ id }) => id);
  meet(critter);

  expect(view.triesLeft).toBe(3);
  offer("berry");
  expect(view.triesLeft).toBe(2);
  wait(GIGGLE_TICKS);
  offer("nut");
  expect(view.triesLeft).toBe(1);
  wait(GIGGLE_TICKS);
  offer("berry");
  wait(END_TICKS - 1);
  expect(view.triesLeft).toBe(0);
  expect(onTheMap()).toContain(critter.id);

  wait(1);
  expect(view.choice).toBeUndefined();
  expect(onTheMap()).not.toContain(critter.id);
  expect(onTheMap()).toContain(other.id);
  expect(session.stickers()).toEqual([]);
  expect(cheered()).toEqual([]);
});

/** A new game on the meadow at night, with the first firefly befriended. */
function befriendFirefly() {
  const game = meetOnTheMeadow("firefly", { timeOfDay: "night" });
  game.meet(game.critter);
  game.offer("berry");
  game.wait(END_TICKS);
  return game;
}

it("a critter of a befriended species is befriended again without a snack when Follow the Bounce is won, which counts for a quest accepted since and gives no second sticker", () => {
  const { session, view, bounceView, other, ...game } = befriendFirefly();
  session.startQuest("scared_mouse");
  expect(session.questStep("scared_mouse")).toBe(0);

  game.meet(other);

  expect(view.choice).toBeUndefined();
  expect(bounceView.playsWith).toBe("firefly");
  game.wait(SHOWING_TICKS);
  const [first, second, third] = bounceView.sequence;
  game.press([first, second]);
  expect(session.questStep("scared_mouse")).toBe(0);
  game.press([third]);
  expect(session.questStep("scared_mouse")).toBe(1);
  expect(session.stickers()).toEqual(["firefly"]);
  expect(game.cheered()).toEqual([]);

  game.wait(END_TICKS - 1);
  expect(bounceView.playsWith).toBe("firefly");
  game.wait(1);
  expect(bounceView.playsWith).toBeUndefined();
  expect(game.cheered()).toEqual([other.id]);
  expect(session.questStep("scared_mouse")).toBe(1);
  expect(session.stickers()).toEqual(["firefly"]);
});

it("a wrong flower befriends nothing, and Follow the Bounce can still be won", () => {
  const { session, bounceView, other, ...game } = befriendFirefly();
  session.startQuest("scared_mouse");
  game.meet(other);
  game.wait(SHOWING_TICKS);
  const [first, second, third] = bounceView.sequence;

  game.press([first, second, (third + 1) % 3]);
  game.wait(OOPS_TICKS + SHOWING_TICKS);

  expect(session.questStep("scared_mouse")).toBe(0);
  expect(bounceView.playsWith).toBe("firefly");
  game.press([first, second, third]);
  expect(session.questStep("scared_mouse")).toBe(1);
});

it("the player can leave Follow the Bounce, which befriends nothing and leaves the critter on the map", () => {
  const { session, wildlife, bounceView, other, ...game } = befriendFirefly();
  session.startQuest("scared_mouse");
  game.meet(other);
  game.wait(SHOWING_TICKS);
  game.press(bounceView.sequence.slice(0, 2));

  game.tick({ backpack: true });

  expect(bounceView.playsWith).toBeUndefined();
  game.wait(1);
  expect(session.questStep("scared_mouse")).toBe(0);
  expect(wildlife.critters().map(({ id }) => id)).toContain(other.id);
  expect(game.cheered()).not.toContain(other.id);
});

it("a second press on the liked snack does not befriend the critter twice", () => {
  const { session, critter, meet, wait, offer } = meetOnTheMeadow("firefly", {
    timeOfDay: "night",
  });
  meet(critter);
  offer("berry");
  session.startQuest("scared_mouse");

  offer("berry");
  wait(END_TICKS);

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
