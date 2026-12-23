import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it, vi } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import { Vec } from "../rules/geom/geom";
import { createSession, restoreSession } from "../rules/session/session";
import { parseMap } from "../rules/world/tilemap";
import { createCompanion } from "./companion";
import { loadItemCatalog } from "./itemCatalog";
import { loadSpecies } from "./speciesCatalog";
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
const itemCatalog = await loadItemCatalog(loader);
const quests = await loadQuests(loader);

const START = new Vec(10, 8);

/** A new game with a befriended frog and snail, and the player at START. */
function followOnTheMeadow() {
  const session = createSession(quests, itemCatalog);
  session.setSpecies(species.map(({ id }) => id));
  session.unlockSticker("frog");
  session.unlockSticker("snail");
  const companion = createCompanion(session, START, { map: meadow, species });
  let player = START;
  return {
    session,
    companion,
    /** Runs ticks in which the player walks step further each time. */
    walk(step: Vec, ticks: number) {
      for (let i = 0; i < ticks; i++) {
        player = player.add(step);
        companion.update(player);
      }
    },
  };
}

it("a chosen companion starts at the player's feet and then trails 0.875 behind", () => {
  const { session, companion, walk } = followOnTheMeadow();

  session.setCompanion("frog");
  walk(new Vec(0, 0), 1);
  expect(companion.state(1)).toMatchObject({
    speciesId: "frog",
    position: { x: 10, z: 8 },
    walking: false,
  });

  walk(new Vec(0.0625, 0), 32);
  expect(companion.state(1)).toMatchObject({
    // The player is at 12.
    position: { x: 11.125, z: 8 },
    facing: "right",
    walking: true,
  });
  expect(companion.state(0.5)?.position.x).toBe(11.09375);

  walk(new Vec(0, 0), 1);
  expect(companion.state(0.5)).toMatchObject({
    position: { x: 11.125, z: 8 },
    walking: false,
  });
});

it("another companion takes the place of the first at the player's feet, and nobody follows once it is sent home", () => {
  const { session, companion, walk } = followOnTheMeadow();
  session.setCompanion("frog");
  walk(new Vec(0.0625, 0), 32);
  const frog = companion.state(1);

  session.setCompanion("snail");
  walk(new Vec(0, 0), 1);
  const snail = companion.state(1);
  expect(snail).toMatchObject({
    speciesId: "snail",
    position: { x: 12, z: 8 },
    walking: false,
  });
  // By the id the frog's model makes way for the snail's.
  expect(snail?.id).not.toBe(frog?.id);

  session.clearCompanion();
  walk(new Vec(0.0625, 0), 32);
  expect(companion.state(1)).toBeUndefined();
});

it.each([
  { saved: "frog", follows: "frog", warnings: 0 },
  // As in a save from before a species was taken out of critters.json.
  { saved: "dragon", follows: undefined, warnings: 1 },
])(
  "a saved companion is at the player's feet from the start, unless it is no species: $saved",
  ({ saved, follows, warnings }) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    // The fields of a save that v1 wrote.
    const session = restoreSession(quests, itemCatalog, {
      quests: {},
      inventory: {
        items: {},
        stickers: [saved],
        companion: saved,
        weapons: null,
      },
      picked: null,
    });

    const companion = createCompanion(session, START, { map: meadow, species });
    const state = companion.state(1);
    companion.update(START);

    expect(state?.speciesId).toBe(follows);
    expect(state?.position).toEqual(
      follows && expect.objectContaining({ x: 10, z: 8 }),
    );
    expect(warn).toHaveBeenCalledTimes(warnings);
    expect(session.companion()).toBe(saved);
    warn.mockRestore();
  },
);
