import { describe, expect, it } from "vitest";
import { seededRng } from "../random";
import { type BouncePhase, BounceRound } from "./bounceRound";
import type { MiniGameInput } from "./input";

/**
 * Ticks at 60 ticks per second: 0.5 s before the first flower, 0.6 s per
 * flower, 0.25 s between two flowers, 2.8 s for the whole showing, 0.8 s of
 * oops, 1.5 s of cheer, and 0.4 s for the bounce of a flower pressed right.
 */
const LEAD_IN_TICKS = 30;
const STEP_TICKS = 36;
const PAUSE_TICKS = 15;
const SHOW_TICKS = 168;
const OOPS_TICKS = 48;
const CHEER_TICKS = 90;
const HOP_TICKS = 24;

/** The sound effect of each flower, from left to right. */
const NOTES = ["bounce_low", "bounce_mid", "bounce_high"];

const NOTHING: MiniGameInput = { moveX: 0, paw: false, menu: false };
const LEFT: MiniGameInput = { ...NOTHING, moveX: -1 };
const RIGHT: MiniGameInput = { ...NOTHING, moveX: 1 };
const PAW: MiniGameInput = { ...NOTHING, paw: true };
const MENU: MiniGameInput = { ...NOTHING, menu: true };

function pick(flower: number): MiniGameInput {
  return { ...NOTHING, pick: flower };
}

/** A flower that is not the given one. */
function otherFlower(flower: number): number {
  return (flower + 1) % 3;
}

/** A round that is played tick by tick, with what it played and reported. */
class Played {
  readonly round: BounceRound;
  wins = 0;
  private heard: string[] = [];

  constructor(seed: number) {
    this.round = new BounceRound(seededRng(seed), {
      // Stands in for the audio device.
      sounds: { playSound: (name) => this.heard.push(name) },
      onWin: () => this.wins++,
    });
  }

  step(input: MiniGameInput): void {
    this.round.update(1 / 60, input);
  }

  wait(ticks: number, input = NOTHING): void {
    for (let i = 0; i < ticks; i++) {
      this.step(input);
    }
  }

  pickAll(flowers: readonly number[]): void {
    flowers.forEach((flower) => this.step(pick(flower)));
  }

  /** The sounds since the last call. */
  takeSounds(): string[] {
    const sounds = this.heard;
    this.heard = [];
    return sounds;
  }

  /** Lets the sequence be shown and gives the flower shown on each tick. */
  watchShowing(): (number | undefined)[] {
    return Array.from({ length: SHOW_TICKS }, () => {
      this.step(NOTHING);
      return this.round.shownFlower;
    });
  }

  /** Lets the sequence be shown and gives the sounds of each tick. */
  listenToShowing(): string[][] {
    this.takeSounds();
    return Array.from({ length: SHOW_TICKS }, () => {
      this.step(NOTHING);
      return this.takeSounds();
    });
  }
}

/** The first round, seed by seed, whose sequence fits. */
function playedWith(fits: (sequence: readonly number[]) => boolean): Played {
  for (let seed = 1; seed < 1000; seed++) {
    const played = new Played(seed);
    if (fits(played.round.sequence)) {
      return played;
    }
  }
  throw new Error("no seed gives such a sequence");
}

const threeDifferent = ([a, b, c]: readonly number[]) =>
  a !== b && b !== c && a !== c;

/**
 * What the ticks of a showing give: first on the tick a flower starts to
 * bounce, rest on the other ticks it bounces, and none while no flower does.
 */
function showing<T>(
  sequence: readonly number[],
  first: (flower: number) => T,
  rest: (flower: number) => T,
  none: T,
): T[] {
  const nothing = (ticks: number) => Array<T>(ticks).fill(none);
  const bouncing = (flower: number) => [
    first(flower),
    ...Array<T>(STEP_TICKS - 1).fill(rest(flower)),
  ];
  return [
    ...nothing(LEAD_IN_TICKS - 1),
    ...bouncing(sequence[0]),
    ...nothing(PAUSE_TICKS),
    ...bouncing(sequence[1]),
    ...nothing(PAUSE_TICKS),
    ...bouncing(sequence[2]),
    // On the last tick it is the player's turn.
    ...nothing(1),
  ];
}

function flowersShown(sequence: readonly number[]): (number | undefined)[] {
  const same = (flower: number) => flower;
  return showing<number | undefined>(sequence, same, same, undefined);
}

describe("a round of Follow the Bounce", () => {
  it("shows the sequence one flower at a time in order, then waits for the player", () => {
    const played = playedWith(threeDifferent);
    const { round } = played;
    expect(round.phase).toBe("showing");

    expect(played.watchShowing()).toEqual(flowersShown(round.sequence));
    expect(round.phase).toBe("repeating");
  });

  it.each([
    { name: "three different flowers", fits: threeDifferent },
    {
      name: "the same flower twice in a row",
      fits: ([a, b, c]: readonly number[]) => a === b && b !== c,
    },
  ])(
    "plays the note of a flower when it starts to bounce and when it is pressed right, with $name",
    ({ fits }) => {
      const played = playedWith(fits);
      const { sequence } = played.round;
      const notes = showing<string[]>(
        sequence,
        (flower) => [NOTES[flower]],
        () => [],
        [],
      );

      expect(played.listenToShowing()).toEqual(notes);

      played.step(pick(sequence[0]));
      expect(played.takeSounds()).toEqual([NOTES[sequence[0]]]);

      // After a mistake the sequence is shown again with its notes.
      played.step(pick(otherFlower(sequence[1])));
      played.wait(OOPS_TICKS);
      expect(played.listenToShowing()).toEqual(notes);
    },
  );

  it.each([
    {
      name: "a tap on the flower being shown",
      input: ([first]: readonly number[]) => pick(first),
    },
    {
      name: "a tap on another flower",
      input: ([first]: readonly number[]) => pick(otherFlower(first)),
    },
    { name: "a move to the left", input: () => LEFT },
    { name: "a paw press", input: () => PAW },
  ])("ignores $name while the sequence is shown", ({ input }) => {
    const played = new Played(7);
    const { round } = played;
    const { sequence } = round;
    played.wait(LEAD_IN_TICKS + STEP_TICKS / 2);
    played.takeSounds();

    played.step(input(sequence));

    expect(round.phase).toBe("showing");
    expect(round.shownFlower).toBe(sequence[0]);
    expect(played.takeSounds()).toEqual([]);
    played.wait(SHOW_TICKS);
    expect(round.highlightedFlower).toBe(1);
    // Had the press counted, the second pick would win early or be a mistake.
    played.pickAll(sequence.slice(0, 2));
    expect(round.phase).toBe("repeating");
    expect(played.wins).toBe(0);
    played.step(pick(sequence[2]));
    expect(played.wins).toBe(1);
  });

  it("is won by repeating the sequence, reports that once, and is done after the cheer", () => {
    const played = new Played(7);
    const { round } = played;
    const { sequence } = round;
    played.wait(SHOW_TICKS);

    played.pickAll(sequence.slice(0, 2));
    expect(played.wins).toBe(0);
    played.takeSounds();
    played.step(pick(sequence[2]));

    expect(played.wins).toBe(1);
    expect(played.takeSounds()).toEqual([NOTES[sequence[2]], "hearts"]);
    expect(round.phase).toBe("cheering");
    played.wait(CHEER_TICKS - 1);
    expect(round.done).toBe(false);
    played.wait(1);
    expect(round.done).toBe(true);

    played.pickAll(sequence);
    expect(played.wins).toBe(1);
  });

  it.each([
    { name: "one mistake on the first flower", mistakes: 1, rightFirst: 0 },
    { name: "one mistake on the third flower", mistakes: 1, rightFirst: 2 },
    { name: "five mistakes in a row", mistakes: 5, rightFirst: 1 },
  ])(
    "shows the same sequence again after a wrong flower, which costs nothing: $name",
    ({ mistakes, rightFirst }) => {
      const played = new Played(7);
      const { round } = played;
      const sequence = [...round.sequence];
      const wrong = otherFlower(sequence[rightFirst]);
      played.wait(SHOW_TICKS);

      for (let i = 0; i < mistakes; i++) {
        played.pickAll(sequence.slice(0, rightFirst));
        played.takeSounds();
        played.step(pick(wrong));

        expect(round.phase).toBe("oops");
        expect(round.wrongFlower).toBe(wrong);
        expect(played.takeSounds()).toEqual(["wrong_snack"]);
        played.wait(OOPS_TICKS - 1);
        expect(round.phase).toBe("oops");
        played.wait(1);
        expect(round.phase).toBe("showing");
        expect(round.wrongFlower).toBeUndefined();
        expect(played.watchShowing()).toEqual(flowersShown(sequence));
      }
      expect(round.done).toBe(false);
      expect(played.wins).toBe(0);

      played.pickAll(sequence);
      expect(played.wins).toBe(1);
    },
  );

  it("lets a flower that was pressed right bounce for 0.4 s", () => {
    const played = new Played(7);
    const { round } = played;
    played.wait(SHOW_TICKS);

    played.step(pick(round.sequence[0]));

    expect(round.hoppingFlower).toBe(round.sequence[0]);
    played.wait(HOP_TICKS - 1);
    expect(round.hoppingFlower).toBe(round.sequence[0]);
    played.wait(1);
    expect(round.hoppingFlower).toBeUndefined();
  });

  it.each([
    { name: "paw at once: the middle flower", moves: [], flower: 1 },
    { name: "left: the first flower", moves: [LEFT], flower: 0 },
    { name: "right: the last flower", moves: [RIGHT], flower: 2 },
    {
      name: "left twice: still the first flower",
      moves: [LEFT, NOTHING, LEFT],
      flower: 0,
    },
    {
      name: "right twice: still the last flower",
      moves: [RIGHT, NOTHING, RIGHT],
      flower: 2,
    },
    {
      name: "right held for three ticks: one flower further only",
      moves: [LEFT, NOTHING, RIGHT, RIGHT, RIGHT],
      flower: 1,
    },
    {
      name: "right held since before the round opened: the middle flower",
      held: RIGHT,
      moves: [RIGHT],
      flower: 1,
    },
  ])(
    "presses the flower that left and right highlighted with paw. $name",
    ({ held = NOTHING, moves, flower }) => {
      const played = playedWith(([first]) => first === flower);
      const { round } = played;
      played.wait(SHOW_TICKS, held);
      played.takeSounds();
      moves.forEach((move) => played.step(move));
      expect(round.highlightedFlower).toBe(flower);

      played.step(PAW);

      expect(round.phase).toBe("repeating");
      expect(played.takeSounds()).toEqual([NOTES[flower]]);
    },
  );

  it.each<{ phase: BouncePhase; reach: (played: Played) => void }>([
    { phase: "showing", reach: (played) => played.wait(LEAD_IN_TICKS) },
    {
      phase: "repeating",
      reach: (played) => {
        played.wait(SHOW_TICKS);
        played.step(pick(played.round.sequence[0]));
      },
    },
    {
      phase: "oops",
      reach: (played) => {
        played.wait(SHOW_TICKS);
        played.step(pick(otherFlower(played.round.sequence[0])));
      },
    },
  ])("is left without a win on menu while $phase", ({ phase, reach }) => {
    const played = new Played(7);
    reach(played);
    expect(played.round.phase).toBe(phase);

    played.step(MENU);

    expect(played.round.done).toBe(true);
    expect(played.wins).toBe(0);
  });

  it("finishes the cheer when menu is pressed during it", () => {
    const played = new Played(7);
    played.wait(SHOW_TICKS);
    played.pickAll(played.round.sequence);

    played.step(MENU);

    expect(played.round.done).toBe(false);
    played.wait(CHEER_TICKS - 1);
    expect(played.round.done).toBe(true);
    expect(played.wins).toBe(1);
  });
});
