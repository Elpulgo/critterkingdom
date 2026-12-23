import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import { Vec } from "../rules/geom/geom";
import { parseCatalog } from "../rules/inventory/catalog";
import { parseQuest } from "../rules/quest/definition";
import { MemoryStore, readSave, writeSave } from "../rules/save/store";
import { snapshotSession } from "../rules/session/state";
import { loadItemCatalog } from "./itemCatalog";
import { loadQuests } from "./quests";
import { openSaving } from "./save/saving";
import { sessionItems } from "./sessionItems";
import { openSession } from "./sessionSave";

const here = { map: "meadow", position: new Vec(3, 4) };

const catalog = parseCatalog(
  ["plank", "berry"].map((id) => ({
    id,
    name: { en: id, sv: id },
    icon: id,
  })),
);

const quests = [
  parseQuest({
    id: "picnic",
    steps: [
      { type: "collect", item: "plank", count: 1 },
      { type: "collect", item: "berry", count: 3 },
    ],
  }),
];

/** Opens the game on what the store holds, as main.ts does. */
function openGame(store: MemoryStore, log?: (line: string) => void) {
  const saving = openSaving({ store, log });
  const session = openSession({ saving, quests, catalog });
  return {
    saving,
    session,
    items: sessionItems(session, "meadow"),
    /** What the game loop does at the end of every tick. */
    endTick: () => saving.flush(here, snapshotSession(session)),
  };
}

function lying(objectId: number, itemId: string) {
  return { objectId, itemId, quest: "", pos: new Vec(1, 1) };
}

it("an item picked up from the map is held and gone from the map after a save and load, and its quest goes on", () => {
  const store = new MemoryStore();
  const plank = lying(7, "plank");
  const berry = lying(8, "berry");
  const otherBerry = lying(9, "berry");
  const first = openGame(store);
  first.session.startQuest("picnic");
  first.items.pick(plank);
  first.endTick();
  // The game is already saved once: this pickup needs a save point of its own.
  first.items.pick(berry);
  first.endTick();

  const { session, items } = openGame(store);

  expect(session.itemCount("plank")).toBe(1);
  expect(session.itemCount("berry")).toBe(1);
  expect([plank, berry, otherBerry].map(items.shown)).toEqual([
    false,
    false,
    true,
  ]);
  expect(session.questEntries()).toMatchObject([
    { status: "active", step: 1, count: 1 },
  ]);
});

it("a save with an item the game does not know starts a new session, and the old save is kept", () => {
  const store = new MemoryStore();
  writeSave(store, "slot1", {
    critter: { name: "Pip", species: "fox", colour: "red" },
    preset: "explorer",
    progress: {
      map: "meadow",
      x: 1,
      y: 2,
      session: { inventory: { items: { berry: 2, golden_acorn: 1 } } },
    },
  });
  const before = store.load("slot1");
  const logged: string[] = [];

  const game = openGame(store, (line) => logged.push(line));

  expect(game.session.itemCount("berry")).toBe(0);
  expect(store.load("slot1-broken")).toBe(before);
  expect(logged).toEqual([expect.stringMatching(/golden_acorn.*slot1-broken/)]);
  // The new session is saved during play like any other.
  game.items.pick(lying(8, "berry"));
  game.endTick();
  expect(openGame(store).session.itemCount("berry")).toBe(1);
});

it("a v1 save keeps its quests from other maps when play goes on in the meadow", async () => {
  const assets = fileURLToPath(new URL("../../../assets", import.meta.url));
  const loader = createAssetLoader({
    manifest: buildManifest(collectAssets(assets), { hashed: false }),
    baseUrl: `${assets}/../`,
    // Stands in for the network: the unhashed URLs are paths in the repository.
    fetch: async (file) => new Response(await readFile(file)),
    // Stand in for the browser's image and audio decoding.
    decodeImage: async (content) => content,
    decodeAudio: async (content) => content,
    fallbacks: { image: new Blob(), audio: new ArrayBuffer() },
    strict: true,
  });
  const store = new MemoryStore();
  const v1Save = "../rules/save/testdata/v1/version2.json";
  store.save("slot1", readFileSync(new URL(v1Save, import.meta.url), "utf8"));

  const saving = openSaving({ store });
  const session = openSession({
    saving,
    quests: await loadQuests(loader),
    catalog: await loadItemCatalog(loader),
  });
  session.startQuest("fix_bridge"); // The only quest given in the meadow.
  saving.flush(here, snapshotSession(session));

  expect(readSave(store, "slot1").progress?.session?.quests).toEqual({
    quests: {
      berry_pie: { status: "active", step: 0, count: 2 },
      missing_hat: { status: "done" },
      fix_bridge: { status: "active", step: 0, count: 0 },
    },
  });
});
