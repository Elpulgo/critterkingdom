import { describe, expect, it } from "vitest";
import { seededRng } from "../random";
import { Bounce, type BounceResult } from "./bounce";

/** A flower that is not the given one. */
function otherFlower(flower: number): number {
  return (flower + 1) % 3;
}

/** Presses the whole sequence in order and returns each result. */
function pressAll(bounce: Bounce): BounceResult[] {
  return bounce.sequence.map((flower) => bounce.press(flower));
}

describe("a round of Follow the Bounce", () => {
  it("is won by the third press of the sequence in order, and not before", () => {
    const bounce = new Bounce(seededRng(1));

    expect(pressAll(bounce)).toEqual(["right", "right", "won"]);
    expect(bounce.progress).toBe(3);
  });

  it.each([{ step: 1 }, { step: 2 }, { step: 3 }])(
    "starts over with the same sequence after a wrong press at step $step, and can still be won",
    ({ step }) => {
      const bounce = new Bounce(seededRng(7));
      const sequence = [...bounce.sequence];
      for (const flower of sequence.slice(0, step - 1)) {
        bounce.press(flower);
      }

      expect(bounce.press(otherFlower(sequence[step - 1]))).toBe("wrong");
      expect(bounce.progress).toBe(0);
      expect(bounce.sequence).toEqual(sequence);
      expect(pressAll(bounce)).toEqual(["right", "right", "won"]);
    },
  );

  it.each([{ flower: -1 }, { flower: 3 }])(
    "takes a press on flower $flower, which does not exist, as wrong",
    ({ flower }) => {
      const bounce = new Bounce(seededRng(3));
      bounce.press(bounce.sequence[0]);

      expect(bounce.press(flower)).toBe("wrong");
      expect(bounce.progress).toBe(0);
    },
  );

  it("stays won whatever is pressed after the win", () => {
    const bounce = new Bounce(seededRng(5));
    const sequence = [...bounce.sequence];
    pressAll(bounce);

    for (const flower of [sequence[0], otherFlower(sequence[0]), -1, 3]) {
      expect(bounce.press(flower)).toBe("won");
      expect(bounce.progress).toBe(3);
      expect(bounce.sequence).toEqual(sequence);
    }
  });
});

describe("the sequence of Follow the Bounce", () => {
  it("has three steps, each one of the three flowers, and uses all three", () => {
    const flowers = new Set<number>();
    for (let seed = 0; seed < 200; seed++) {
      const { sequence } = new Bounce(seededRng(seed));
      expect(sequence).toHaveLength(3);
      sequence.forEach((flower) => flowers.add(flower));
    }

    expect([...flowers].sort()).toEqual([0, 1, 2]);
  });

  it("is the same for the same seed", () => {
    for (let seed = 0; seed < 20; seed++) {
      expect(new Bounce(seededRng(seed)).sequence).toEqual(
        new Bounce(seededRng(seed)).sequence,
      );
    }
  });
});
