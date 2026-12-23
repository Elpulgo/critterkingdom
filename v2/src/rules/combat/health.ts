/** How many petals a new critter begins with. */
export const START_PETALS = 3;

/** The most petals a critter can ever grow to hold. */
export const MAX_PETALS = 5;

/** The item that gives a critter that holds it room for one more petal. */
export const BIG_PETAL = "big_petal";

/** The petal maximum of a critter that holds this many Big Petals. */
export function petalMaximum(bigPetals: number): number {
  return Math.min(MAX_PETALS, START_PETALS + bigPetals);
}

/** How long a critter cannot be hurt again after a hit, in seconds. */
export const INVULNERABLE_SECONDS = 1;

/** The game time in seconds since the adventure began. */
export type Clock = () => number;

/**
 * Absorbs the rounding of clock times, so that everything timed ends on its
 * tick: two times that are sixty ticks of 1/60 s apart can differ by a hair
 * under 1.
 */
const CLOCK_SLACK = 1e-9;

/** Whether the clock time now has come to time, both in seconds. */
export function reached(now: number, time: number): boolean {
  return now >= time - CLOCK_SLACK;
}

/**
 * The critter's petals, the second after a hit in which nothing can hurt it,
 * and the nap it takes when the petals run out. A new Health has START_PETALS
 * petals, which is also its maximum.
 */
export class Health {
  private readonly clock: Clock;
  private petalsLeft = START_PETALS;
  private petalMax = START_PETALS;
  /** When the last hit took petals; undefined before the first. */
  private lastHit?: number;

  constructor(clock: Clock) {
    this.clock = clock;
  }

  /** How many petals the critter has now. */
  petals(): number {
    return this.petalsLeft;
  }

  /** How many petals the critter can hold now. */
  max(): number {
    return this.petalMax;
  }

  /** Whether the last hit is less than INVULNERABLE_SECONDS ago. */
  invulnerable(): boolean {
    return this.hurtWithin(INVULNERABLE_SECONDS);
  }

  /** Whether the last hit that took petals is less than seconds ago. */
  hurtWithin(seconds: number): boolean {
    return (
      this.lastHit !== undefined &&
      !reached(this.clock(), this.lastHit + seconds)
    );
  }

  /** Seconds since the last hit that took petals; undefined before the first. */
  sinceHit(): number | undefined {
    return this.lastHit === undefined ? undefined : this.clock() - this.lastHit;
  }

  /** Whether the critter has lost all its petals and naps until wake. */
  napping(): boolean {
    return this.petalsLeft === 0;
  }

  /**
   * Takes damage petals, at most those that are left, and makes the critter
   * invulnerable; losing the last petal starts the nap. Does nothing and
   * returns false when damage is not positive, while the critter is
   * invulnerable and during a nap.
   */
  hit(damage: number): boolean {
    if (damage <= 0 || this.napping() || this.invulnerable()) {
      return false;
    }
    this.petalsLeft = Math.max(0, this.petalsLeft - damage);
    this.lastHit = this.clock();
    return true;
  }

  /**
   * Gives count petals back, up to the maximum. Does nothing when count is not
   * positive and during a nap.
   */
  heal(count: number): void {
    if (count <= 0 || this.napping()) {
      return;
    }
    this.petalsLeft = Math.min(this.petalMax, this.petalsLeft + count);
  }

  /**
   * Raises the maximum by one petal, which starts empty. Returns false when the
   * maximum is MAX_PETALS already.
   */
  growMax(): boolean {
    if (this.petalMax >= MAX_PETALS) {
      return false;
    }
    this.petalMax++;
    return true;
  }

  /** Ends the nap with as many petals as the critter can hold. */
  wake(): void {
    this.petalsLeft = this.petalMax;
  }
}
