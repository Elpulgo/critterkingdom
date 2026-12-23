import { describe, expect, it } from "vitest";
import { seededRng } from "../random";
import { parseSpecies } from "./species";
import { Spawner, type Zone } from "./spawner";

const HOUR = 60 * 60;

const day = { timeOfDay: "day" } as const;
const night = { timeOfDay: "night" } as const;

const frog = { id: "frog", rarity: "common" };
const newt = { id: "newt", rarity: "uncommon" };
const axolotl = { id: "axolotl", rarity: "rare" };
const firefly = { id: "firefly", rarity: "uncommon", activeAt: ["night"] };

/** Game time in seconds, moved on by hand. */
interface GameTime {
  now: number;
}

/** A spawner of the critters, which live in the pond unless they say otherwise. */
function spawnerOf(
  critters: object[],
  zones: Zone[],
  time: GameTime = { now: 0 },
): Spawner {
  const species = parseSpecies(
    critters.map((critter) => ({ habitat: "pond", likes: "nut", ...critter })),
  );
  return new Spawner(species, zones, seededRng(1), () => time.now);
}

function pond(max: number, respawnSeconds = 0): Zone {
  return { id: "pond-1", habitat: "pond", max, respawnSeconds };
}

function speciesIn(spawner: Spawner, zone: string): string[] {
  return spawner.present(zone).map(({ species }) => species.id);
}

describe("a spawner", () => {
  it("draws species in proportion to their rarity, and the same ones for the same seed", () => {
    const run = () => {
      const spawner = spawnerOf([frog, newt, axolotl], [pond(10_000)]);
      spawner.update(day);
      return speciesIn(spawner, "pond-1");
    };
    const first = run();

    // Weights 6, 3 and 1 over 10 000 draws expect these counts; 200 either way
    // is more than four standard deviations for each.
    const expected = { frog: 6000, newt: 3000, axolotl: 1000 };
    for (const [id, count] of Object.entries(expected)) {
      const drawn = first.filter((other) => other === id).length;
      expect(Math.abs(drawn - count), `${id} drawn ${drawn}`).toBeLessThan(201);
    }
    expect(run()).toEqual(first);
  });

  it("puts only active critters of the zone's own habitat in a zone", () => {
    const heron = { id: "heron", rarity: "common", needsFlag: "bridge_fixed" };
    const squirrel = { id: "squirrel", rarity: "common", habitat: "forest" };
    const wood = { id: "wood-1", habitat: "forest", max: 2, respawnSeconds: 0 };
    const spawner = spawnerOf(
      [firefly, frog, heron, squirrel],
      [pond(4), wood],
    );

    spawner.update(day);

    expect(speciesIn(spawner, "pond-1")).toEqual([
      "frog",
      "frog",
      "frog",
      "frog",
    ]);
    expect(speciesIn(spawner, "wood-1")).toEqual(["squirrel", "squirrel"]);
  });

  it("leaves a zone short until one of its species becomes active", () => {
    const spawner = spawnerOf([firefly], [pond(3, HOUR)]);

    spawner.update(day);
    expect(speciesIn(spawner, "pond-1")).toEqual([]);

    spawner.update(night);
    expect(speciesIn(spawner, "pond-1")).toEqual([
      "firefly",
      "firefly",
      "firefly",
    ]);
  });

  it("fills the place of a removed critter only after the respawn time", () => {
    const time = { now: 10 };
    const spawner = spawnerOf([frog], [pond(3, 30)], time);
    const idsAt = (now: number) => {
      time.now = now;
      spawner.update(day);
      return spawner.present("pond-1").map(({ id }) => id);
    };
    expect(idsAt(10)).toEqual([1, 2, 3]);
    expect(idsAt(10), "a full zone stays as it is").toEqual([1, 2, 3]);

    spawner.remove(1);

    expect(idsAt(10)).toEqual([2, 3]);
    expect(idsAt(39)).toEqual([2, 3]);
    expect(idsAt(40)).toEqual([2, 3, 4]);
  });

  it("sends a night critter away when day comes and fills its place at once", () => {
    const dragonfly = { id: "dragonfly", rarity: "common", activeAt: ["day"] };
    const spawner = spawnerOf([firefly, dragonfly], [pond(2, HOUR)]);

    spawner.update(night);
    expect(speciesIn(spawner, "pond-1")).toEqual(["firefly", "firefly"]);

    spawner.update(day);
    expect(speciesIn(spawner, "pond-1")).toEqual(["dragonfly", "dragonfly"]);
  });

  it("flags exactly the rare critters as rare", () => {
    const spawner = spawnerOf([frog, newt, axolotl], [pond(100)]);

    spawner.update(day);

    const present = spawner.present("pond-1");
    const flagged = present.filter(({ rare }) => rare);
    expect(flagged.length, "rare critters among 100 draws").toBeGreaterThan(0);
    expect(flagged).toEqual(
      present.filter(({ species }) => species.id === "axolotl"),
    );
  });
});
