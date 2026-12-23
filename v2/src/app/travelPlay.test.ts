import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import { Vec } from "../rules/geom/geom";
import { type Commands, worldCommands } from "../rules/input/commands";
import type { Rng } from "../rules/random";
import { MemoryStore, readSave } from "../rules/save/store";
import { createSession, restoreSession } from "../rules/session/session";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import { type Actors, createActors } from "./actors";
import { loadItemCatalog } from "./itemCatalog";
import { openSaving } from "./save/saving";
import { sessionItems } from "./sessionItems";
import { sessionPieces } from "./sessionPieces";
import { loadSpecies } from "./speciesList";
import { loadQuests } from "./talkContent";
import { createTravel } from "./travel";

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

/** Only the villagers draw from it. */
const rng: Rng = () => 0.5;

const quests = await loadQuests(loader);
const itemCatalog = await loadItemCatalog(loader);
const species = await loadSpecies(loader);
const restore = (state: unknown) => restoreSession(quests, itemCatalog, state);

async function loadStage(mapName: string): Promise<{ map: GameMap }> {
  const { map } = await loader.loadMap(mapName);
  return { map: parseMap(map) };
}

/** A new game in the store, with the shipped files and the rules of main.ts. */
async function startGame(store: MemoryStore) {
  const saving = openSaving({ store, checkSession: restore });
  const session = createSession(quests, itemCatalog);
  saving.useSession(() => session.snapshot());
  session.onSavePoint(() => saving.markDirty());

  const place = (
    mapName: string,
    map: GameMap,
    entrance?: Vec,
  ): { mapName: string; map: GameMap; actors: Actors } => ({
    mapName,
    map,
    actors: createActors(map, rng, {
      entrance,
      awaitRelease: entrance !== undefined,
      items: sessionItems(session, mapName),
      pieces: sessionPieces(session, mapName, itemCatalog, species),
    }),
  });
  const { map: startMap } = saving.start;
  let here = place(startMap, (await loadStage(startMap)).map);

  /** The load under way, or the last one. */
  let loading: Promise<unknown> = Promise.resolve();
  const travel = createTravel({
    load(mapName) {
      const stage = loadStage(mapName);
      loading = stage;
      return stage;
    },
    enter({ map }, mapName, spawn) {
      here = place(mapName, map, spawn);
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
  function tick(pointer?: Commands["pointer"]) {
    const asked = { move: new Vec(0, 0), paw: false, backpack: false, pointer };
    const { map, mapName, actors } = here;
    actors.update(TICK, worldCommands(asked, travel.underWay()));
    travel.update(TICK, map, actors.player.pos);
    if (travel.underWay()) {
      actors.player.walkAlong([]);
    }
    saving.flush({
      map: here.mapName,
      position: here.actors.player.pos,
    });
    return here.mapName !== mapName;
  }

  return {
    session,
    feet: () => here.actors.player.pos,
    /**
     * Holds a finger on the ground until the fox comes out on another map, and
     * for a second after that. Returns the name of the map.
     */
    async walkToAnotherMap(point: Vec) {
      let arrived = false;
      for (let ticks = 0; ticks < 20 / TICK && !arrived; ticks++) {
        arrived = tick({ point });
        await loading;
      }
      for (let ticks = 0; ticks < 1 / TICK; ticks++) {
        tick({ point });
      }
      tick(); // Lets go.
      return here.mapName;
    },
  };
}

it("the fox walks from the village into the house and out to the meadow, and the game is saved on each arrival", async () => {
  const store = new MemoryStore();
  const progress = () => readSave(store, "slot1").progress;
  const { session, feet, walkToAnotherMap } = await startGame(store);
  // The Missing Hat begins with going to the meadow.
  session.startQuest("missing_hat");
  expect(feet()).toEqual(new Vec(20.5, 19.5));

  expect(await walkToAnotherMap(new Vec(11.5, 10.5))).toBe("house");
  expect(feet()).toEqual(new Vec(5.5, 7.5));
  expect(progress()).toEqual({
    map: "house",
    x: 5.5,
    y: 7.5,
    session: session.snapshot(),
  });
  expect(restore(progress()?.session).questStep("missing_hat")).toBe(0);

  expect(await walkToAnotherMap(new Vec(5.5, 9.5))).toBe("village");
  expect(feet()).toEqual(new Vec(11.5, 12.5));

  expect(await walkToAnotherMap(new Vec(38.5, 16))).toBe("meadow");
  expect(feet()).toEqual(new Vec(3.5, 16));
  expect(progress()).toEqual({
    map: "meadow",
    x: 3.5,
    y: 16,
    session: session.snapshot(),
  });

  const { start } = openSaving({ store, checkSession: restore });
  expect(start).toMatchObject({ map: "meadow", position: new Vec(3.5, 16) });
  expect(restore(start.session).questStep("missing_hat")).toBe(1);
});

const maps = new Map<string, GameMap>();
for (const path of loader.list("maps")) {
  const name = path.replace(/^maps\/|\.tmj$/g, "");
  maps.set(name, (await loadStage(name)).map);
}
const warps = [...maps].flatMap(([from, { warps }]) =>
  warps.map(({ targetMap, targetSpawn }) => ({ from, targetMap, targetSpawn })),
);

it.each(warps)(
  "the fox that comes from $from arrives at $targetSpawn on $targetMap, and can walk on from there",
  ({ targetMap, targetSpawn }) => {
    const map = maps.get(targetMap)!;
    const entrance = map.spawn(targetSpawn)!;
    const arrive = () => createActors(map, rng, { entrance });
    const nothing = { move: new Vec(0, 0), paw: false, backpack: false };

    const { player } = arrive();
    expect(player.pos.sub(entrance).len()).toBeLessThanOrEqual(1);
    expect(map.warpAt(player.pos)).toBeUndefined();

    const walked = [
      new Vec(0, 1),
      new Vec(0, -1),
      new Vec(1, 0),
      new Vec(-1, 0),
    ].map((move) => {
      const actors = arrive();
      const from = actors.player.pos;
      for (let ticks = 0; ticks < 0.5 / TICK; ticks++) {
        actors.update(TICK, { ...nothing, move });
      }
      return actors.player.pos.sub(from).len();
    });
    expect(Math.max(...walked)).toBeGreaterThan(1);

    // The rest of the map is where its default spawn is.
    const actors = arrive();
    const point = map.defaultSpawn()!;
    for (let ticks = 0; ticks < 20 / TICK; ticks++) {
      actors.update(TICK, { ...nothing, pointer: { point } });
    }
    expect(actors.player.pos).toEqual(point);
  },
);
