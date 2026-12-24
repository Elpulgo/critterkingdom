import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import { parseEnemies } from "../rules/combat/enemies";
import { Vec } from "../rules/geom/geom";
import type { Commands } from "../rules/input/commands";
import type { Rng } from "../rules/random";
import { MemoryStore } from "../rules/save/store";
import { createSession } from "../rules/session/session";
import { parseMap } from "../rules/world/tilemap";
import { createActors } from "./actors";
import { loadItemCatalog } from "./itemCatalog";
import { openSaving } from "./save/saving";
import { sessionFight } from "./sessionFight";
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

const newSession = () => createSession(quests, itemCatalog);

/** The fox at a spot of a shipped map, with the fight as main.ts wires it. */
async function play(mapName: string, start: Vec, session = newSession()) {
  const map = parseMap((await loader.loadMap(mapName)).map);
  const fight = sessionFight(session, {
    definitions,
    preset: "explorer",
    paused: () => false,
  });
  // A roll that no drop of a slime hits.
  const rng: Rng = () => 0.9;
  const actors = createActors(map, rng, {
    start,
    items: sessionItems(session, mapName),
    fight: fight.needs,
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

it("a map entered after the player picks Little Explorer leaves out the enemies for explorers only, although the game began before the pick", async () => {
  const map = parseMap((await loader.loadMap("testroom")).map);
  const saving = openSaving({ store: new MemoryStore() });
  const fight = sessionFight(newSession(), {
    definitions,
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
