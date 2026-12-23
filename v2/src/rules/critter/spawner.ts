import type { Rng } from "../random";
import { active, type CritterWorld } from "./conditions";
import type { Rarity, Species } from "./species";

/**
 * The spawn weights of the rarities: a species is drawn in proportion to its
 * weight among the active species of a habitat.
 */
export const COMMON_WEIGHT = 6;
export const UNCOMMON_WEIGHT = 3;
export const RARE_WEIGHT = 1;

const WEIGHTS: Readonly<Record<Rarity, number>> = {
  common: COMMON_WEIGHT,
  uncommon: UNCOMMON_WEIGHT,
  rare: RARE_WEIGHT,
};

/** An area of the map where critters of one habitat appear. */
export interface Zone {
  /** Names the zone; unique among the zones of a spawner. */
  readonly id: string;
  /** The habitat of the species that appear here. */
  readonly habitat: string;
  /** How many critters the zone holds at once. */
  readonly max: number;
  /**
   * How many seconds of game time the place of a removed critter stays empty
   * before it is filled again.
   */
  readonly respawnSeconds: number;
}

/** One critter present in a zone. */
export interface Spawned {
  /** Identifies this critter for remove; unique per spawner. */
  readonly id: number;
  readonly species: Species;
  /** Whether the species is rare, so the caller can make it sparkle. */
  readonly rare: boolean;
}

interface ZoneState {
  readonly zone: Zone;
  present: Spawned[];
  /** The game time at which each place freed by remove may be filled again. */
  respawnAt: number[];
}

/**
 * Keeps a few critters present in each zone, drawn by rarity from the zone's
 * habitat among the species active in the current world.
 */
export class Spawner {
  private readonly species: readonly Species[];
  private readonly zones: readonly ZoneState[];
  private readonly rng: Rng;
  private readonly clock: () => number;
  private lastId = 0;

  /**
   * A spawner for the zones that draws from species with rng. The clock gives
   * the game time in seconds, which stands still while the game is paused. No
   * zone holds critters until the first update.
   */
  constructor(
    species: readonly Species[],
    zones: readonly Zone[],
    rng: Rng,
    clock: () => number,
  ) {
    this.species = species;
    this.zones = zones.map((zone) => ({ zone, present: [], respawnAt: [] }));
    this.rng = rng;
    this.clock = clock;
  }

  /**
   * Brings every zone up to date with the world: critters whose conditions no
   * longer hold leave and free their place at once, places whose respawn time
   * has come are freed, and every free place gets its own weighted draw from
   * the zone's active species. A zone with no active species stays short.
   */
  update(world: CritterWorld): void {
    const now = this.clock();
    for (const state of this.zones) {
      state.present = state.present.filter(({ species }) =>
        active(species, world),
      );
      state.respawnAt = state.respawnAt.filter((at) => at > now);
      this.fill(state, world);
    }
  }

  /**
   * The critters in the zone in the order they appeared, none for an unknown
   * zone. The list is a copy the caller may keep.
   */
  present(zoneId: string): Spawned[] {
    const state = this.zones.find(({ zone }) => zone.id === zoneId);
    return [...(state?.present ?? [])];
  }

  /**
   * Takes the critter with the id away, for example when it hops off after
   * Snack Time. Its place stays empty until the zone's respawnSeconds of game
   * time have passed. An unknown id is ignored.
   */
  remove(id: number): void {
    for (const state of this.zones) {
      const index = state.present.findIndex((critter) => critter.id === id);
      if (index >= 0) {
        state.present.splice(index, 1);
        state.respawnAt.push(this.clock() + state.zone.respawnSeconds);
        return;
      }
    }
  }

  /** Draws a critter for every free place of the zone. */
  private fill(state: ZoneState, world: CritterWorld): void {
    const { zone, present, respawnAt } = state;
    const free = zone.max - present.length - respawnAt.length;
    if (free <= 0) {
      return;
    }
    const candidates = this.species.filter(
      (species) => species.habitat === zone.habitat && active(species, world),
    );
    for (let i = 0; i < free; i++) {
      const species = draw(candidates, this.rng);
      if (!species) {
        return;
      }
      this.lastId++;
      present.push({
        id: this.lastId,
        species,
        rare: species.rarity === "rare",
      });
    }
  }
}

/**
 * Picks one of the candidates, each with a chance in proportion to its weight;
 * undefined when there are none.
 */
function draw(candidates: readonly Species[], rng: Rng): Species | undefined {
  const total = candidates.reduce(
    (sum, { rarity }) => sum + WEIGHTS[rarity],
    0,
  );
  let left = Math.floor(rng() * total);
  return candidates.find(({ rarity }) => {
    left -= WEIGHTS[rarity];
    return left < 0;
  });
}
