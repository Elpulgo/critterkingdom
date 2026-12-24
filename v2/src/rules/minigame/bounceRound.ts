import type { Rng } from "../random";
import { Bounce, BOUNCE_FLOWERS, BOUNCE_STEPS } from "./bounce";
import type { MiniGameInput, Sounds } from "./input";

/** The pause, in seconds, before the first flower of the sequence bounces. */
const LEAD_IN = 0.5;

/** How long, in seconds, each flower of the sequence bounces. */
const STEP_TIME = 0.6;

/** The pause, in seconds, between two flowers of the sequence. */
const PAUSE = 0.25;

/** How long, in seconds, a flower that was pressed right bounces. */
const HOP_TIME = 0.4;

/** How long, in seconds, each phase that ends by itself lasts. */
const PHASE_TIME = {
  showing: LEAD_IN + BOUNCE_STEPS * STEP_TIME + (BOUNCE_STEPS - 1) * PAUSE,
  oops: 0.8,
  cheering: 1.5,
};

/**
 * Absorbs the rounding of summed tick lengths, so that a time is up on the tick
 * that reaches it.
 */
const TIME_SLACK = 1e-9;

/** The note of each flower, by flower. */
const NOTES = ["bounce_low", "bounce_mid", "bounce_high"];

/**
 * What a round of Follow the Bounce is doing.
 *
 * - showing: the flowers of the sequence bounce one at a time, in order
 * - repeating: it waits for the player to press the flowers in that order
 * - oops: it shows which flower was wrong, before it shows the sequence again
 * - cheering: the round is won and the critter cheers, before the round is done
 */
export type BouncePhase = "showing" | "repeating" | "oops" | "cheering";

export interface BounceRoundOptions {
  /** Plays the sound effects; without it the round is silent. */
  sounds?: Sounds;
  /** Called once, on the tick the round is won, before the cheer. */
  onWin?: () => void;
}

/**
 * A round of Follow the Bounce with a befriended critter: three flowers bounce
 * in an order of three steps, and the player presses them in the same order.
 *
 * A pick presses that flower. Left and right move a highlight one flower at a
 * time, and paw presses the highlighted flower. All of that counts only while
 * the player repeats the sequence. A wrong flower costs nothing: the same
 * sequence is shown again, as many times as it takes. Menu leaves the round
 * without a win, except during the cheer.
 */
export class BounceRound {
  private readonly rules: Bounce;
  private readonly sounds?: Sounds;
  private readonly onWin?: () => void;

  private currentPhase: BouncePhase = "showing";
  /** How long the current phase has lasted, in seconds. */
  private elapsed = 0;
  private over = false;

  private highlight = Math.floor(BOUNCE_FLOWERS / 2);
  /** The flower that was pressed wrong last. */
  private wrong?: number;
  /** The flower that was pressed right last, and how long it has bounced. */
  private hop?: { readonly flower: number; seconds: number };
  /** The step of the sequence whose note played last in this showing. */
  private soundedStep?: number;
  /**
   * The direction held on the tick before: -1, 0 or 1. It is kept up to date in
   * every phase, so that a direction held since before the player's turn does
   * not move the highlight.
   */
  private lastMoveX = 0;

  /** Starts to show a sequence that is drawn from the random source. */
  constructor(rng: Rng, { sounds, onWin }: BounceRoundOptions = {}) {
    this.rules = new Bounce(rng);
    this.sounds = sounds;
    this.onWin = onWin;
  }

  get phase(): BouncePhase {
    return this.currentPhase;
  }

  /** The flowers to press, in order. */
  get sequence(): readonly number[] {
    return this.rules.sequence;
  }

  /** How many flowers have been pressed right in a row; all of them once won. */
  get progress(): number {
    return this.rules.progress;
  }

  /**
   * The flower that bounces while the sequence is shown; undefined in the
   * pauses and in the other phases.
   */
  get shownFlower(): number | undefined {
    const step = this.shownStep();
    return step === undefined ? undefined : this.sequence[step];
  }

  /**
   * The flower that paw presses. It has a value in every phase, but matters to
   * the player only while they repeat the sequence.
   */
  get highlightedFlower(): number {
    return this.highlight;
  }

  /** The flower that was wrong, during the oops; undefined in other phases. */
  get wrongFlower(): number | undefined {
    return this.currentPhase === "oops" ? this.wrong : undefined;
  }

  /** The flower that was pressed right last, while it bounces. */
  get hoppingFlower(): number | undefined {
    return this.hop?.flower;
  }

  /** Whether the round is over, after the cheer or because the player left. */
  get done(): boolean {
    return this.over;
  }

  /** Runs one tick of dtSeconds with what the player did in it. */
  update(dtSeconds: number, input: MiniGameInput): void {
    const moveX = Math.sign(input.moveX);
    const turned = moveX !== this.lastMoveX;
    this.lastMoveX = moveX;

    if (this.over) {
      return;
    }
    this.runHop(dtSeconds);
    if (input.menu && this.currentPhase !== "cheering") {
      this.over = true;
      return;
    }
    if (this.currentPhase !== "repeating") {
      this.runPhase(this.currentPhase, dtSeconds);
      this.playShownNote();
      return;
    }

    if (input.pick !== undefined) {
      this.press(input.pick);
      return;
    }
    if (turned) {
      this.highlight = Math.min(
        Math.max(this.highlight + moveX, 0),
        BOUNCE_FLOWERS - 1,
      );
    }
    if (input.paw) {
      this.press(this.highlight);
    }
  }

  /** Runs the phase on, and starts the next one once its time is up. */
  private runPhase(
    phase: Exclude<BouncePhase, "repeating">,
    dtSeconds: number,
  ): void {
    this.elapsed += dtSeconds;
    if (this.elapsed < PHASE_TIME[phase] - TIME_SLACK) {
      return;
    }
    switch (phase) {
      case "showing":
        this.startPhase("repeating");
        break;
      case "oops":
        this.soundedStep = undefined;
        this.startPhase("showing");
        break;
      case "cheering":
        this.over = true;
        break;
    }
  }

  private startPhase(phase: BouncePhase): void {
    this.currentPhase = phase;
    this.elapsed = 0;
  }

  /**
   * The step of the sequence whose flower bounces while the sequence is shown;
   * undefined in the pauses and in the other phases.
   */
  private shownStep(): number | undefined {
    const seconds = this.elapsed + TIME_SLACK - LEAD_IN;
    if (this.over || this.currentPhase !== "showing" || seconds < 0) {
      return undefined;
    }
    const step = Math.floor(seconds / (STEP_TIME + PAUSE));
    const intoStep = seconds - step * (STEP_TIME + PAUSE);
    return step < BOUNCE_STEPS && intoStep < STEP_TIME ? step : undefined;
  }

  /** Plays the note of the shown flower on the tick it starts to bounce. */
  private playShownNote(): void {
    const step = this.shownStep();
    if (step === undefined || step === this.soundedStep) {
      return;
    }
    this.soundedStep = step;
    this.play(NOTES[this.sequence[step]]);
  }

  /** Runs the bounce of the flower that was pressed right, until it ends. */
  private runHop(dtSeconds: number): void {
    if (!this.hop) {
      return;
    }
    this.hop.seconds += dtSeconds;
    if (this.hop.seconds >= HOP_TIME - TIME_SLACK) {
      this.hop = undefined;
    }
  }

  private press(flower: number): void {
    this.highlight = flower;
    const result = this.rules.press(flower);
    if (result === "wrong") {
      this.wrong = flower;
      this.hop = undefined;
      this.startPhase("oops");
      this.play("wrong_snack");
      return;
    }
    this.hop = { flower, seconds: 0 };
    this.play(NOTES[flower]);
    if (result === "won") {
      this.startPhase("cheering");
      this.onWin?.();
      this.play("hearts");
    }
  }

  private play(name: string): void {
    this.sounds?.playSound(name);
  }
}
