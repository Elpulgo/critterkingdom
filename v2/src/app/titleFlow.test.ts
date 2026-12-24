import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Texture } from "three";
import { expect, it } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import { parsePotDrops } from "../rules/combat/drops";
import { parseEnemies } from "../rules/combat/enemies";
import { Vec } from "../rules/geom/geom";
import {
  MemoryStore,
  readSave,
  type Store,
  writeSave,
} from "../rules/save/store";
import { Title, type TitleResult } from "../rules/title/title";
import { parseMap } from "../rules/world/tilemap";
import { createActors } from "./actors";
import { loadItemCatalog } from "./itemCatalog";
import { loadSpecies } from "./speciesList";
import { loadQuests } from "./talkContent";
import { createTitleTaps, openGame, previewOf } from "./titleFlow";

const repoFolder = join(fileURLToPath(import.meta.url), "../../../..");

const loader = createAssetLoader({
  manifest: buildManifest(collectAssets(join(repoFolder, "assets")), {
    hashed: false,
  }),
  baseUrl: `${repoFolder}/`,
  // Stands in for the network: the unhashed URLs are paths in the repository.
  fetch: async (file) => new Response(await readFile(file)),
  // Stand in for the browser's image and audio decoding.
  decodeImage: async () => new Texture(),
  decodeAudio: async (content) => content,
  fallbacks: { image: new Texture(), audio: new ArrayBuffer() },
  strict: true,
});

const content = {
  loader,
  quests: await loadQuests(loader),
  itemCatalog: await loadItemCatalog(loader),
  potDrops: parsePotDrops(await loader.loadJson("data/pots.json")),
  species: await loadSpecies(loader),
  enemies: parseEnemies(await loader.loadJson("data/enemies.json")),
  log: () => {},
};

/** The title of this store, played by what its buttons do. */
function openTitle(store: Store) {
  const title = new Title(store);
  const started: TitleResult[] = [];
  const previews: string[] = [];
  const taps = createTitleTaps(title, {
    show() {},
    setPreview: (species, coatId) => previews.push(`${coatId} ${species}`),
    onStart: (result) => started.push(result),
  });
  return { title, taps, started, previews };
}

/** Taps a grey bunny called Tuva together in this slot, up to its game. */
function makeBunny(store: Store, slot: number): TitleResult {
  const { taps, started } = openTitle(store);
  taps.onSlot(slot);
  taps.onSpecies("bunny");
  taps.onNext();
  taps.onColour("grey");
  taps.onNext();
  expect(started).toEqual([]);
  taps.onName("Tuva");
  expect(started).toHaveLength(1);
  return started[0];
}

const TUVA = { name: "Tuva", species: "bunny", colour: "grey" };

it("a new player lands in the village as the critter they made, and the next title offers to continue it", async () => {
  const store = new MemoryStore();

  const choice = makeBunny(store, 1);
  const { saving, stage } = await openGame({ ...content, store }, choice);

  expect(saving.critter).toEqual(TUVA);
  expect(stage.models[0].object.children.map(({ name }) => name)).toContain(
    "bunny",
  );
  expect(saving.start).toEqual({ map: "village" });
  const { player } = createActors(stage.map, () => 0.5, {
    start: saving.start.position,
  });
  // The village's default spawn.
  expect(player.pos).toEqual(new Vec(20.5, 19.5));

  saving.saveNow({ map: "village", position: new Vec(12, 13) });

  expect(new Title(store).continueSlot).toEqual({
    number: 1,
    state: "filled",
    critter: TUVA,
  });
});

it("continuing a slot goes on at its saved place, with its quests", async () => {
  const store = new MemoryStore();
  const first = await openGame({ ...content, store }, makeBunny(store, 2));
  first.session.startQuest("berry_pie");
  first.saving.flush({ map: "meadow", position: new Vec(5.5, 16) });

  const { taps, started } = openTitle(store);
  taps.onContinue();
  const { saving, session, stage } = await openGame(
    { ...content, store },
    started[0],
  );

  expect(saving.start).toMatchObject({
    map: "meadow",
    position: new Vec(5.5, 16),
  });
  const { map: meadow } = await loader.loadMap("meadow");
  expect(stage.map.warps).toEqual(parseMap(meadow).warps);
  expect(session.questStep("berry_pie")).toBe(0);
});

it("a new critter that did not fit in the storage is still played, and is saved in its own slot when there is room", async () => {
  const pip = { name: "Pip", species: "fox", colour: "orange" };
  const saves = new MemoryStore();
  writeSave(saves, "slot1", { critter: pip, preset: "" });
  let isFull = true;
  // Stands in for the browser's storage, which can run full.
  const store: Store = {
    load: (key) => saves.load(key),
    save(key, data) {
      if (isFull) {
        throw new Error("storage is full");
      }
      saves.save(key, data);
    },
  };
  const logged: string[] = [];

  const { saving } = await openGame(
    { ...content, store, log: (line) => logged.push(line) },
    makeBunny(store, 3),
  );
  // The critter and the slot played last.
  expect(logged).toEqual([
    expect.stringContaining("storage is full"),
    expect.stringContaining("storage is full"),
  ]);
  expect(saving.critter).toEqual(TUVA);

  isFull = false;
  saving.saveNow({ map: "village", position: new Vec(12, 13) });
  expect(readSave(store, "slot3").critter).toEqual(TUVA);
  expect(readSave(store, "slot1").critter).toEqual(pip);
});

it("the preview is the selected species in the selected coat, from the species step on", () => {
  const store = new MemoryStore();
  writeSave(store, "slot1", { critter: TUVA, preset: "" });
  const { title, taps, previews } = openTitle(store);
  expect(previewOf(title)).toBeUndefined();

  taps.onSlot(2);
  expect(previewOf(title)).toEqual({ species: "fox", coatId: "orange" });
  taps.onSpecies("hedgehog");
  expect(previewOf(title)).toEqual({ species: "hedgehog", coatId: "brown" });
  taps.onNext();
  taps.onColour("pink");
  expect(previewOf(title)).toEqual({ species: "hedgehog", coatId: "pink" });

  taps.onNext();
  // The scene is asked for it after every tap.
  expect(previews).toEqual([
    "orange fox",
    "brown hedgehog",
    "brown hedgehog",
    "pink hedgehog",
    "pink hedgehog",
  ]);
});
