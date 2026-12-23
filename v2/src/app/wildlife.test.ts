import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import type { TimeOfDay } from "../rules/critter/species";
import { Vec } from "../rules/geom/geom";
import { seededRng } from "../rules/random";
import { parseMap } from "../rules/world/tilemap";
import { standingWalls } from "../rules/world/walls";
import { loadSpecies } from "./speciesCatalog";
import { createWildlife, type WildCritter, type Wildlife } from "./wildlife";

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
const walls = standingWalls(meadow);
const species = await loadSpecies(loader);

/** The zone round the pond of the meadow. */
const POND_SHORE = "pond_shore";

const day = (): TimeOfDay => "day";
const night = (): TimeOfDay => "night";

function meadowLife(seed: number, timeOfDay: () => TimeOfDay): Wildlife {
  return createWildlife(meadow, species, seededRng(seed), { timeOfDay });
}

/** The id of the only zone that the critter stands in; the zones lie apart. */
function zoneOf({ wild }: WildCritter): string | undefined {
  return meadow.spawnZones.find(({ rect }) => rect.contains(wild.pos))?.id;
}

function atThePond(wildlife: Wildlife): WildCritter[] {
  return wildlife.critters().filter((one) => zoneOf(one) === POND_SHORE);
}

/** The feet box is smaller than a cell, so its corners are in all its cells. */
function standsInAWall({ wild }: WildCritter): boolean {
  // A box that only touches a wall is not in it.
  const { min, max } = wild.box().inset(1e-6);
  return [min.x, max.x].some((x) =>
    [min.y, max.y].some((y) => walls.solid(Math.floor(x), Math.floor(y))),
  );
}

it("fills the zones of the meadow with critters of their habitat, which never leave their zone or enter a wall", () => {
  const habitats = new Map(
    meadow.spawnZones.map(({ id, habitat }) => [id, habitat]),
  );
  for (let seed = 1; seed <= 5; seed++) {
    const wildlife = meadowLife(seed, day);
    wildlife.update(TICK, FAR);
    const homes = new Map(
      wildlife.critters().map((critter) => [critter.id, zoneOf(critter)]),
    );
    expect([...homes.values()], `seed ${seed}`).toEqual([
      ...["pond_shore", "pond_shore", "pond_shore"],
      ...["meadow_north", "meadow_north", "meadow_north"],
      ...["meadow_south", "meadow_south", "meadow_south"],
    ]);

    const misplaced = new Set<WildCritter>();
    for (let tick = 0; tick < 30 / TICK; tick++) {
      for (const critter of wildlife.critters()) {
        const zone = zoneOf(critter);
        if (
          zone === undefined ||
          zone !== homes.get(critter.id) ||
          habitats.get(zone) !== critter.species.habitat ||
          standsInAWall(critter)
        ) {
          misplaced.add(critter);
        }
      }
      wildlife.update(TICK, FAR);
    }
    expect([...misplaced], `seed ${seed}`).toEqual([]);
  }
});

it.each([
  { name: "never by day", timeOfDay: day, visitors: ["dragonfly", "frog"] },
  {
    name: "by night",
    timeOfDay: night,
    visitors: ["dragonfly", "firefly", "frog"],
  },
])("shows a firefly at the pond $name", ({ timeOfDay, visitors }) => {
  const seen = new Set<string>();
  for (let seed = 1; seed <= 30; seed++) {
    const wildlife = meadowLife(seed, timeOfDay);
    wildlife.update(TICK, FAR);
    atThePond(wildlife).forEach(({ species }) => seen.add(species.id));
  }

  expect([...seen].sort()).toEqual(visitors);
});

it("fills the place of a removed critter only after the zone's respawn time", () => {
  const wildlife = meadowLife(1, day);
  const pondIdsAfter = (seconds: number) => {
    for (let i = 0; i < seconds; i++) {
      wildlife.update(1, FAR);
    }
    return atThePond(wildlife).map(({ id }) => id);
  };
  const [first, second, third] = pondIdsAfter(1);

  wildlife.remove(second);

  expect(pondIdsAfter(1)).toEqual([first, third]);
  // The meadow gives no time for its pond, so it is a minute.
  expect(pondIdsAfter(58)).toEqual([first, third]);
  const refilled = pondIdsAfter(1);
  expect(refilled).toHaveLength(3);
  expect(refilled.slice(0, 2)).toEqual([first, third]);
  expect(refilled).not.toContain(second);
});

it("draws a critter between its last two ticks until its hop has landed", () => {
  const wildlife = meadowLife(1, day);
  wildlife.update(TICK, FAR);
  const [critter] = wildlife.critters();
  const drawn = (alpha: number) => wildlife.states(alpha)[0];

  let inTheAir = 0;
  // The longest rest and one hop take less than 3 seconds.
  for (let tick = 0; tick < 3 / TICK; tick++) {
    const from = critter.wild.pos;
    const fromHeight = critter.wild.hopHeight();
    const wasHopping = critter.wild.state() === "hopping";
    wildlife.update(TICK, FAR);
    const to = critter.wild.pos;

    const halfway = drawn(0.5);
    expect(halfway.position.x).toBeCloseTo((from.x + to.x) / 2);
    expect(halfway.position.z).toBeCloseTo((from.y + to.y) / 2);
    expect(halfway.hopHeight).toBeCloseTo(
      (fromHeight + critter.wild.hopHeight()) / 2,
    );
    expect(halfway.hopping).toBe(wasHopping);
    inTheAir += halfway.hopping ? 1 : 0;
  }
  expect(inTheAir).toBeGreaterThan(0);
});
