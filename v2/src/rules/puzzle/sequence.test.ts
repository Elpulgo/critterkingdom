import { describe, expect, it } from "vitest";
import { Sequence } from "./sequence";
import type { PressResult } from "./sequence";

describe("a sequence of puzzle pieces", () => {
  it.each<{
    name: string;
    pieces: number;
    presses: number[];
    want: PressResult[];
    wantProgress: number;
    wantSolved: boolean;
  }>([
    {
      name: "is solved by the last piece when every piece is pressed in order",
      pieces: 3,
      presses: [0, 1, 2],
      want: ["advanced", "advanced", "solved"],
      wantProgress: 3,
      wantSolved: true,
    },
    {
      name: "is solved by the first press when it has a single piece",
      pieces: 1,
      presses: [0],
      want: ["solved"],
      wantProgress: 1,
      wantSolved: true,
    },
    {
      name: "resets to nothing on a wrong first press",
      pieces: 3,
      presses: [2],
      want: ["reset"],
      wantProgress: 0,
      wantSolved: false,
    },
    {
      name: "resets to nothing on a wrong press midway",
      pieces: 3,
      presses: [0, 2],
      want: ["advanced", "reset"],
      wantProgress: 0,
      wantSolved: false,
    },
    {
      name: "resets to nothing when the last pressed piece is pressed again",
      pieces: 3,
      presses: [0, 1, 1],
      want: ["advanced", "advanced", "reset"],
      wantProgress: 0,
      wantSolved: false,
    },
    {
      name: "counts a wrong press of the first piece as a new first press",
      pieces: 3,
      presses: [0, 1, 0],
      want: ["advanced", "advanced", "reset"],
      wantProgress: 1,
      wantSolved: false,
    },
    {
      name: "can be finished after a reset on the first piece",
      pieces: 3,
      presses: [0, 1, 0, 1, 2],
      want: ["advanced", "advanced", "reset", "advanced", "solved"],
      wantProgress: 3,
      wantSolved: true,
    },
    {
      name: "takes an index outside the pieces as a wrong press",
      pieces: 3,
      presses: [0, 3],
      want: ["advanced", "reset"],
      wantProgress: 0,
      wantSolved: false,
    },
    {
      name: "stays solved whatever is pressed after the solve",
      pieces: 3,
      presses: [0, 1, 2, 2, 0, 1],
      want: ["advanced", "advanced", "solved", "solved", "solved", "solved"],
      wantProgress: 3,
      wantSolved: true,
    },
  ])("$name", ({ pieces, presses, want, wantProgress, wantSolved }) => {
    const sequence = new Sequence(pieces);

    expect(presses.map((piece) => sequence.press(piece))).toEqual(want);
    expect(sequence.progress).toBe(wantProgress);
    expect(sequence.solved).toBe(wantSolved);
  });

  it("cannot be made without pieces", () => {
    expect(() => new Sequence(0)).toThrow("puzzle: sequence of 0 pieces");
  });
});
