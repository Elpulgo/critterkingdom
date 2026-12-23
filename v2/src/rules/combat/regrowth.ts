import type { Health } from "./health";

/** How long it takes to regrow one petal outside a fight, in seconds. */
export const REGROW_SECONDS = 20;

/**
 * Slowly gives the critter its petals back while it is not in a fight. The time
 * towards the next petal is held, not lost, during a fight and a nap. Time at
 * full petals does not count, so the first petal after a hit from full takes all
 * of REGROW_SECONDS.
 */
export class Regrowth {
  private readonly health: Health;
  /** The seconds that count towards the next petal. */
  private grownFor = 0;

  constructor(health: Health) {
    this.health = health;
  }

  /** Moves the regrowth on by dtSeconds of game time. */
  update(dtSeconds: number, fighting: boolean): void {
    const { health } = this;
    if (fighting || health.napping()) {
      return;
    }
    this.grownFor += dtSeconds;
    if (this.grownFor >= REGROW_SECONDS) {
      health.heal(1);
      this.grownFor -= REGROW_SECONDS;
    }
    if (health.petals() >= health.max()) {
      this.grownFor = 0;
    }
  }
}
