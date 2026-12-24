import { describe, expect, it } from "vitest";
import { parseSpecies } from "../critter/species";
import { parseCatalog } from "../inventory/catalog";
import type { MiniGameInput } from "./input";
import { type SnackEnding, type SnackPhase, SnackRound } from "./snackRound";

/**
 * Ticks at 60 ticks per second: 0.8 s of giggling, and 1.5 s of hearts or of
 * hopping off.
 */
const GIGGLE_TICKS = 48;
const END_TICKS = 90;

/** The snacks offered, from left to right. */
const SNACKS = parseCatalog(
  ["berry", "cookie", "nut"].map((id) => ({
    id,
    name: { en: id, sv: id },
    icon: id,
    snack: true,
  })),
).items();
const BERRY = 0;
const COOKIE = 1;
const NUT = 2;

const NOTHING: MiniGameInput = { moveX: 0, paw: false, menu: false };
const LEFT: MiniGameInput = { ...NOTHING, moveX: -1 };
const RIGHT: MiniGameInput = { ...NOTHING, moveX: 1 };
const PAW: MiniGameInput = { ...NOTHING, paw: true };
const MENU: MiniGameInput = { ...NOTHING, menu: true };

function pick(snack: number): MiniGameInput {
  return { ...NOTHING, pick: snack };
}

/** A round that is played tick by tick, with what it played and reported. */
class Played {
  readonly round: SnackRound;
  readonly endings: SnackEnding[] = [];
  readonly heard: string[] = [];

  constructor(likes: string) {
    const [frog] = parseSpecies([
      { id: "frog", habitat: "pond", rarity: "common", likes },
    ]);
    this.round = new SnackRound(frog, SNACKS, {
      // Stands in for the audio device.
      sounds: { playSound: (name) => this.heard.push(name) },
      onEnd: (ending) => this.endings.push(ending),
    });
  }

  step(input: MiniGameInput): void {
    this.round.update(1 / 60, input);
  }

  wait(ticks: number): void {
    for (let i = 0; i < ticks; i++) {
      this.step(NOTHING);
    }
  }
}

describe("a round of Snack Time, tick by tick", () => {
  it("befriends the critter with the right snack, reports that once, and is done after the hearts", () => {
    const played = new Played("cookie");
    const { round } = played;

    played.step(pick(COOKIE));

    expect(played.endings).toEqual(["befriended"]);
    expect(played.heard).toEqual(["befriend", "hearts"]);
    expect(round.phase).toBe("hearts");
    expect(round.giggledSnack).toBeUndefined();
    played.wait(END_TICKS - 1);
    expect(round.done).toBe(false);
    played.wait(1);
    expect(round.done).toBe(true);

    played.step(pick(COOKIE));
    expect(played.endings).toEqual(["befriended"]);
  });

  it("giggles at a wrong snack, which costs a try, and then lets the player pick again", () => {
    const played = new Played("cookie");
    const { round } = played;

    played.step(pick(BERRY));

    expect(played.heard).toEqual(["wrong_snack"]);
    expect(round.phase).toBe("giggling");
    expect(round.giggledSnack).toBe(BERRY);
    expect(round.triesLeft).toBe(2);
    expect(played.endings).toEqual([]);
    played.wait(GIGGLE_TICKS - 1);
    expect(round.phase).toBe("giggling");
    played.wait(1);
    expect(round.phase).toBe("choosing");
    expect(round.giggledSnack).toBeUndefined();
    expect(round.done).toBe(false);

    played.step(pick(COOKIE));
    expect(played.endings).toEqual(["befriended"]);
  });

  it("makes the critter hop off at the third wrong snack, reports that once, and is done after the hop-off", () => {
    const played = new Played("cookie");
    const { round } = played;
    for (const wrong of [BERRY, NUT]) {
      played.step(pick(wrong));
      played.wait(GIGGLE_TICKS);
    }
    expect(played.endings).toEqual([]);

    played.step(pick(BERRY));

    expect(played.endings).toEqual(["hopped_off"]);
    expect(played.heard).toEqual(["wrong_snack", "wrong_snack", "wrong_snack"]);
    expect(round.phase).toBe("hopping_off");
    expect(round.giggledSnack).toBe(BERRY);
    expect(round.triesLeft).toBe(0);
    played.wait(END_TICKS - 1);
    expect(round.done).toBe(false);
    played.wait(1);
    expect(round.done).toBe(true);
    expect(played.endings).toEqual(["hopped_off"]);
  });

  it.each([
    { name: "a second tap on the same wrong snack", input: pick(BERRY) },
    { name: "a tap on the right snack", input: pick(COOKIE) },
    { name: "a move to the right", input: RIGHT },
    { name: "a paw press", input: PAW },
  ])("ignores $name while the critter giggles", ({ input }) => {
    const played = new Played("cookie");
    const { round } = played;
    played.step(pick(BERRY));
    played.wait(GIGGLE_TICKS - 2);

    played.step(input);

    expect(round.phase).toBe("giggling");
    expect(round.triesLeft).toBe(2);
    expect(round.highlightedSnack).toBe(BERRY);
    expect(played.endings).toEqual([]);
    expect(played.heard).toEqual(["wrong_snack"]);
    // The ignored input does not count once the giggle is over either.
    played.wait(2);
    expect(round.phase).toBe("choosing");
    expect(round.triesLeft).toBe(2);
    expect(round.highlightedSnack).toBe(BERRY);
  });

  it.each([
    { name: "paw at once: the middle snack", moves: [], snack: COOKIE },
    { name: "left: the first snack", moves: [NOTHING, LEFT], snack: BERRY },
    { name: "right: the last snack", moves: [NOTHING, RIGHT], snack: NUT },
    {
      name: "left twice: still the first snack",
      moves: [NOTHING, LEFT, NOTHING, LEFT],
      snack: BERRY,
    },
    {
      name: "right twice: still the last snack",
      moves: [NOTHING, RIGHT, NOTHING, RIGHT],
      snack: NUT,
    },
    {
      name: "right held for three ticks: one snack further only",
      moves: [NOTHING, LEFT, NOTHING, RIGHT, RIGHT, RIGHT],
      snack: COOKIE,
    },
    {
      name: "right held since before the round opened: the middle snack",
      moves: [RIGHT, RIGHT],
      snack: COOKIE,
    },
  ])(
    "offers the snack that left and right highlighted with paw. $name",
    ({ moves, snack }) => {
      const played = new Played(SNACKS[snack].id);
      moves.forEach((move) => played.step(move));
      expect(played.round.highlightedSnack).toBe(snack);

      played.step(PAW);

      expect(played.endings).toEqual(["befriended"]);
    },
  );

  it.each<{ phase: SnackPhase; picks: number[] }>([
    { phase: "choosing", picks: [] },
    { phase: "giggling", picks: [BERRY] },
    { phase: "hearts", picks: [COOKIE] },
    { phase: "hopping_off", picks: [BERRY, BERRY, BERRY] },
  ])("takes no notice of menu while $phase", ({ phase, picks }) => {
    /** What the round does from the phase on, tick by tick, after the input. */
    const goesOn = (input: MiniGameInput) => {
      const played = new Played("cookie");
      const { round, endings, heard } = played;
      for (const snack of picks) {
        // Lets the giggle at the previous snack end, if there was one.
        played.wait(GIGGLE_TICKS);
        played.step(pick(snack));
      }
      expect(round.phase).toBe(phase);
      const ticks = Array.from({ length: END_TICKS }, (_, tick) => {
        played.step(tick === 0 ? input : NOTHING);
        return [round.phase, round.triesLeft, round.done];
      });
      return { ticks, endings, heard };
    };

    expect(goesOn(MENU)).toEqual(goesOn(NOTHING));
  });
});
