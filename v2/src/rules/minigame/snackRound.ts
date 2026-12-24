import { type Outcome, SnackTime } from "../critter/snackTime";
import type { Species } from "../critter/species";
import type { Item } from "../inventory/catalog";
import type { MiniGameInput, Sounds } from "./input";

/** How long, in seconds, each phase that ends by itself lasts. */
const PHASE_TIME = {
  giggling: 0.8,
  hearts: 1.5,
  hopping_off: 1.5,
};

/**
 * Absorbs the rounding of summed tick lengths, so that a time is up on the tick
 * that reaches it.
 */
const TIME_SLACK = 1e-9;

/**
 * What a round of Snack Time is doing.
 *
 * - choosing: it waits for the player to offer a snack
 * - giggling: the critter giggles at a wrong snack, before the player may
 *   choose again
 * - hearts: the critter is befriended, before the round is done
 * - hopping_off: the critter hops off after the last wrong snack, before the
 *   round is done
 */
export type SnackPhase = "choosing" | "giggling" | "hearts" | "hopping_off";

/** How a round of Snack Time can end. */
export type SnackEnding = Exclude<Outcome, "giggled">;

export interface SnackRoundOptions {
  /** Plays the sound effects; without it the round is silent. */
  sounds?: Sounds;
  /** Called once, on the tick the round ends, before its reaction is shown. */
  onEnd?: (ending: SnackEnding) => void;
}

/**
 * A round of Snack Time with a wild critter: the player offers it one of the
 * snacks, and sees how it reacts.
 *
 * A pick offers that snack. Left and right move a highlight one snack at a
 * time, starting on the middle one, and paw offers the highlighted snack. All
 * of that counts only while the player chooses. Menu does nothing: the round
 * ends when the right snack befriends the critter or the last wrong one makes
 * it hop off.
 */
export class SnackRound {
  private readonly rules: SnackTime;
  private readonly snacks: readonly Item[];
  private readonly sounds?: Sounds;
  private readonly onEnd?: (ending: SnackEnding) => void;

  private currentPhase: SnackPhase = "choosing";
  /** How long the current phase has lasted, in seconds. */
  private elapsed = 0;
  private over = false;

  private highlight: number;
  /** The snack that was wrong last. */
  private wrong?: number;
  /**
   * The direction held on the tick before: -1, 0 or 1. It is undefined before
   * the first tick, because a direction held on that tick was pressed before
   * the round opened and does not move the highlight.
   */
  private lastMoveX?: number;

  /** Starts a round with the snacks to offer, in order from left to right. */
  constructor(
    species: Species,
    snacks: readonly Item[],
    { sounds, onEnd }: SnackRoundOptions = {},
  ) {
    this.rules = new SnackTime(species);
    this.snacks = snacks;
    this.sounds = sounds;
    this.onEnd = onEnd;
    this.highlight = Math.floor(snacks.length / 2);
  }

  get phase(): SnackPhase {
    return this.currentPhase;
  }

  /** How many wrong snacks may still be offered before the critter hops off. */
  get triesLeft(): number {
    return this.rules.triesLeft;
  }

  /**
   * The snack that paw offers, counted from 0 at the left. After an offer it is
   * the snack that was offered, so during the hearts it is the right one.
   */
  get highlightedSnack(): number {
    return this.highlight;
  }

  /**
   * The snack that was wrong, while the critter giggles at it or hops off;
   * undefined in the other phases.
   */
  get giggledSnack(): number | undefined {
    const shown =
      this.currentPhase === "giggling" || this.currentPhase === "hopping_off";
    return shown ? this.wrong : undefined;
  }

  /** Whether the round has ended and the hearts or the hop-off were shown. */
  get done(): boolean {
    return this.over;
  }

  /** Runs one tick of dtSeconds with what the player did in it. */
  update(dtSeconds: number, input: MiniGameInput): void {
    const moveX = Math.sign(input.moveX);
    const turned = this.lastMoveX !== undefined && moveX !== this.lastMoveX;
    this.lastMoveX = moveX;

    if (this.currentPhase !== "choosing") {
      this.runPhase(this.currentPhase, dtSeconds);
      return;
    }

    if (input.pick !== undefined) {
      this.offer(input.pick);
      return;
    }
    if (turned) {
      this.highlight = Math.min(
        Math.max(this.highlight + moveX, 0),
        this.snacks.length - 1,
      );
    }
    if (input.paw) {
      this.offer(this.highlight);
    }
  }

  /** Runs the critter's reaction on, until its time is up. */
  private runPhase(
    phase: Exclude<SnackPhase, "choosing">,
    dtSeconds: number,
  ): void {
    this.elapsed += dtSeconds;
    if (this.elapsed < PHASE_TIME[phase] - TIME_SLACK) {
      return;
    }
    if (phase === "giggling") {
      this.startPhase("choosing");
    } else {
      this.over = true;
    }
  }

  private startPhase(phase: SnackPhase): void {
    this.currentPhase = phase;
    this.elapsed = 0;
  }

  /** Offers the critter a snack and starts its reaction. */
  private offer(snack: number): void {
    this.highlight = snack;
    const outcome = this.rules.offer(this.snacks[snack].id);
    if (outcome === "befriended") {
      this.startPhase("hearts");
      this.play("befriend");
      this.play("hearts");
      this.onEnd?.(outcome);
      return;
    }
    this.wrong = snack;
    this.play("wrong_snack");
    if (outcome === "giggled") {
      this.startPhase("giggling");
      return;
    }
    this.startPhase("hopping_off");
    this.onEnd?.(outcome);
  }

  private play(name: string): void {
    this.sounds?.playSound(name);
  }
}
