import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import { parseBossRewards } from "../rules/combat/bosses";
import { parseEnemies } from "../rules/combat/enemies";
import { Player } from "../rules/entity/player";
import { Vec } from "../rules/geom/geom";
import type { Commands } from "../rules/input/commands";
import { parseQuest } from "../rules/quest/definition";
import type { Rng } from "../rules/random";
import { MemoryStore } from "../rules/save/store";
import {
  createSession,
  restoreSession,
  type Session,
} from "../rules/session/session";
import {
  defaultPreferences,
  storePreferences,
} from "../rules/settings/preferences";
import { parseMap } from "../rules/world/tilemap";
import { standingWalls } from "../rules/world/walls";
import { createActors } from "./actors";
import type { CompanionSpot } from "./companion";
import { createFight } from "./fight";
import { loadItemCatalog } from "./itemCatalog";
import { createLiveSettings } from "./liveSettings";
import { openSaving } from "./save/saving";
import { type SessionFight, sessionFight } from "./sessionFight";
import { sessionItems } from "./sessionItems";
import { loadQuests } from "./talkContent";

const TICK = 1 / 60;

const repoFolder = join(fileURLToPath(import.meta.url), "../../../..");

const loader = createAssetLoader({
  manifest: buildManifest(collectAssets(join(repoFolder, "assets")), {
    hashed: false,
  }),
  baseUrl: `${repoFolder}/`,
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
const definitions = await loader
  .loadJson("data/enemies.json")
  .then(parseEnemies);
const bossRewards = await loader
  .loadJson("data/bosses.json")
  .then(parseBossRewards);

const newSession = () => createSession(quests, itemCatalog);

/** The fight of a session, wired as main.ts does it. */
const fightOf = (session: Session, rewards = bossRewards) =>
  sessionFight(session, {
    definitions,
    bossRewards: rewards,
    preset: "explorer",
    paused: () => false,
  });

/** The fox at a spot of a shipped map. */
async function play(
  mapName: string,
  start: Vec,
  session = newSession(),
  companion?: () => CompanionSpot,
) {
  const map = parseMap((await loader.loadMap(mapName)).map);
  const fight = fightOf(session);
  // A roll that no drop of a slime hits.
  const rng: Rng = () => 0.9;
  const actors = createActors(map, rng, {
    start,
    items: sessionItems(session, mapName),
    fight: fight.needs,
    companion,
  });

  /** Runs one tick in the order of the game loop. */
  function tick(commands: Partial<Commands> = {}) {
    const nothing = { move: new Vec(0, 0), paw: false, backpack: false };
    actors.update(TICK, { ...nothing, ...commands });
    fight.update();
  }
  return { session, actors, fight, tick };
}

it("defeating the three slimes of the meadow moves Slimes in the Berry Patch on to its last step", async () => {
  // Just below the berry patch.
  const { session, actors, tick } = await play("meadow", new Vec(19.5, 7));
  session.startQuest("slimes_in_the_berry_patch");
  const quest = () =>
    session.questEntries().find(({ quest: { id } }) => id.startsWith("slimes"));
  const slimes = () =>
    actors.tapTargets.filter(({ id }) => id === "sulky_slime");
  expect(slimes()).toHaveLength(3);
  expect(quest()).toMatchObject({ step: 0, count: 0 });

  /** Taps a slime and waits until it is defeated, for 20 seconds at most. */
  function defeatASlime() {
    const [target] = slimes();
    const left = slimes().length - 1;
    tick({ pointer: { point: target.pos, target } });
    for (let ticks = 0; ticks < 20 / TICK && slimes().length > left; ticks++) {
      tick();
    }
  }

  defeatASlime();
  expect(quest()).toMatchObject({ step: 0, count: 1 });
  defeatASlime();
  expect(quest()).toMatchObject({ step: 0, count: 2 });
  defeatASlime();
  expect(quest()).toMatchObject({ step: 1, status: "active" });
});

it("a slime that the companion defeats counts for Slimes in the Berry Patch", async () => {
  const session = newSession();
  session.startQuest("slimes_in_the_berry_patch");
  // The fox stands far from the slimes, and the companion right beside one.
  const { tick } = await play("meadow", new Vec(19.5, 11), session, () => ({
    id: 1,
    pos: new Vec(19.5, 3),
  }));
  const quest = () =>
    session.questEntries().find(({ quest: { id } }) => id.startsWith("slimes"));

  for (let ticks = 0; ticks < 180; ticks++) {
    tick();
  }
  expect(quest()).toMatchObject({ step: 0, count: 0 });
  tick();
  expect(quest()).toMatchObject({ step: 0, count: 1 });
});

it("clearing the slime room of the glow cave moves on a quest to clear it", async () => {
  const sweep = parseQuest({
    id: "cave_sweep",
    steps: [
      { type: "clear", room: "slime_room" },
      { type: "talk", npc: "baker_badger" },
    ],
  });
  const { session, actors, tick } = await play(
    "glow_cave",
    new Vec(8, 9),
    createSession([sweep], itemCatalog),
  );
  session.startQuest("cave_sweep");
  const slimes = () =>
    actors.tapTargets.filter(({ id }) => id === "sulky_slime");

  for (const left of [1, 0]) {
    expect(session.questStep("cave_sweep")).toBe(0);
    const [target] = slimes();
    tick({ pointer: { point: target.pos, target } });
    expect(actors.roomLocked("slime_room")).toBe(true);
    for (let ticks = 0; ticks < 20 / TICK && slimes().length > left; ticks++) {
      tick();
    }
  }

  expect(session.questStep("cave_sweep")).toBe(1);
  expect(actors.roomLocked("slime_room")).toBe(false);
});

it("a Big Petal makes room for a new, empty petal on the tick it is picked up, and the next game starts with it full", async () => {
  // The Big Petal of the test room lies at (10, 9.5), 2 units to the right.
  const { session, fight, tick } = await play("testroom", new Vec(8, 9.5));
  expect(fight.petals()).toEqual({ petals: 3, maxPetals: 3 });

  for (
    let ticks = 0;
    ticks < 60 && session.itemCount("big_petal") < 1;
    ticks++
  ) {
    expect(fight.petals().maxPetals).toBe(3);
    tick({ move: new Vec(1, 0) });
  }

  expect(session.itemCount("big_petal")).toBe(1);
  expect(fight.petals()).toEqual({ petals: 3, maxPetals: 4 });

  const { fight: later } = await play("testroom", new Vec(8, 9.5), session);
  expect(later.petals()).toEqual({ petals: 4, maxPetals: 4 });
});

describe("a befriended boss", () => {
  /**
   * The fox on a visit to a boss's test room, where the boss stands at (8, 3). It
   * goes without createActors, which gives nobody a boss to take the stars of.
   */
  async function enter(room: string, fight: SessionFight) {
    const map = parseMap((await loader.loadMap(room)).map);
    const start = new Vec(8, 8);
    const player = new Player(start);
    const { health, ...needs } = fight.needs;
    const { bosses, feed, update } = createFight(map, {
      ...needs,
      health,
      player,
      walls: standingWalls(map),
      entrance: start,
      rng: () => 0.9,
      onWake: (wakePoint) => player.place(wakePoint),
    });
    const [boss] = bosses;

    /** Takes every star as soon as it can be hit, and feeds the hungry boss. */
    function beatAndFeed() {
      for (let ticks = 0; !boss.hungry(); ticks++) {
        if (ticks === 120 / TICK) {
          throw new Error("the boss still fights after two minutes");
        }
        health.heal(health.max());
        update(TICK);
        boss.hit(1);
      }
      player.place(boss.pos);
      expect(feed()).toBe(true);
    }
    return { boss, beatAndFeed };
  }

  /** What the player has, with one text per item, such as "berry 2". */
  const belongings = (session: Session) => ({
    items: session
      .inventory()
      .items()
      .map(({ item, count }) => `${item.id} ${count}`)
      .sort(),
    weapons: session.weapons(),
    stickers: session.stickers(),
  });

  it.each([
    {
      boss: "grumbling_grub",
      room: "grubroom",
      items: ["glow_hat 1", "glow_seed 1"],
      weapons: ["sturdy_stick"],
      inUse: "sturdy_stick",
    },
    {
      boss: "bristlecone",
      room: "bristleconeroom",
      items: ["glow_seed 1", "splash_boots 1"],
      weapons: [],
      inUse: "stick",
    },
    {
      boss: "cranky_crab",
      room: "crabroom",
      items: ["big_petal 1", "glow_seed 1"],
      weapons: ["sparkle_wand"],
      inUse: "sparkle_wand",
    },
    {
      boss: "queen_grumblebee",
      room: "queenroom",
      items: ["big_petal 1", "glow_seed 1"],
      weapons: [],
      inUse: "stick",
    },
  ])(
    "gives its sticker and the rewards of v1, and a new weapon is in use at once: $boss",
    async ({ boss, room, items, weapons, inUse }) => {
      const session = newSession();
      const fight = fightOf(session);
      const { beatAndFeed } = await enter(room, fight);

      beatAndFeed();

      expect(belongings(session)).toEqual({ items, weapons, stickers: [boss] });
      expect(fight.needs.weapon()).toBe(inUse);
    },
  );

  it("gives its sticker alone when bosses.json has no rewards for it", async () => {
    const session = newSession();
    const { beatAndFeed } = await enter(
      "grubroom",
      fightOf(session, new Map()),
    );

    beatAndFeed();

    expect(belongings(session)).toEqual({
      items: [],
      weapons: [],
      stickers: ["grumbling_grub"],
    });
  });

  it.each([
    { held: 2, left: 1 },
    { held: 0, left: 0 },
  ])(
    "eats one berry, and does without when the player holds none: $held held",
    async ({ held, left }) => {
      const session = newSession();
      for (let i = 0; i < held; i++) {
        session.give("berry");
      }
      const berriesSaved: number[] = [];
      session.onSavePoint(() => berriesSaved.push(session.itemCount("berry")));
      const { boss, beatAndFeed } = await enter("grubroom", fightOf(session));

      beatAndFeed();

      expect(boss.friend()).toBe(true);
      expect(session.stickers()).toEqual(["grumbling_grub"]);
      expect(session.itemCount("berry")).toBe(left);
      // The one save has the rewards and no longer the eaten berry.
      expect(berriesSaved).toEqual([left]);
    },
  );

  it("is still a friend on the next visit, and after a reload fights again but gives nothing more", async () => {
    const session = newSession();
    const fight = fightOf(session);
    const { beatAndFeed } = await enter("crabroom", fight);
    beatAndFeed();
    const given = belongings(session);
    expect((await enter("crabroom", fight)).boss.friend()).toBe(true);

    const reloaded = restoreSession(quests, itemCatalog, session.snapshot());
    const again = await enter("crabroom", fightOf(reloaded));
    expect(again.boss.stars()).toBe(5);
    again.beatAndFeed();

    expect(again.boss.friend()).toBe(true);
    expect(belongings(reloaded)).toEqual(given);
  });

  it("makes room for a fourth, empty petal when it gives a Big Petal", async () => {
    const fight = fightOf(newSession());
    const { beatAndFeed } = await enter("crabroom", fight);
    beatAndFeed();
    fight.needs.health.heal(3);
    expect(fight.petals()).toEqual({ petals: 3, maxPetals: 3 });

    fight.update();

    expect(fight.petals()).toEqual({ petals: 3, maxPetals: 4 });
  });
});

it("a map entered after the player picks Little Explorer leaves out the enemies for explorers only, although the game began before the pick", async () => {
  const map = parseMap((await loader.loadMap("testroom")).map);
  const saving = openSaving({ store: new MemoryStore() });
  const fight = sessionFight(newSession(), {
    definitions,
    bossRewards,
    get preset() {
      return saving.preset;
    },
    paused: () => false,
  });
  const beasts = () =>
    createActors(map, () => 0.9, {
      start: new Vec(8, 9.5),
      fight: fight.needs,
    }).tapTargets.filter(({ id }) => id === "thistle_beast").length;
  expect(beasts()).toBe(1);

  saving.usePreset("little-explorer");

  expect(beasts()).toBe(0);
});

it("the player's choice of Peaceful mode holds from the start of the game, at once when it changes, and on later maps", async () => {
  const map = parseMap((await loader.loadMap("testroom")).map);
  const store = new MemoryStore();
  storePreferences(store, { ...defaultPreferences, peaceful: true });
  const liveSettings = createLiveSettings({ store });
  const fight = sessionFight(newSession(), {
    definitions,
    bossRewards,
    preset: "explorer",
    get peaceful() {
      return liveSettings.current().peaceful;
    },
    // The settings screen is open all the time.
    paused: () => true,
  });
  const enterMap = () =>
    createActors(map, () => 0.9, {
      start: new Vec(8, 9.5),
      fight: fight.needs,
    });
  const asleep = (actors: ReturnType<typeof enterMap>) =>
    actors.enemyStates(1).map((enemy) => enemy.asleep);
  const actors = enterMap();
  expect(asleep(actors)).toEqual([true, true, true]);
  liveSettings.attach(actors);

  liveSettings.change({ ...liveSettings.current(), peaceful: false });
  expect(asleep(actors)).toEqual([false, false, false]);
  expect(asleep(enterMap())).toEqual([false, false, false]);

  liveSettings.change({ ...liveSettings.current(), peaceful: true });
  expect(asleep(actors)).toEqual([true, true, true]);
  expect(asleep(enterMap())).toEqual([true, true, true]);
});
