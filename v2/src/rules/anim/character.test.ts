import { describe, expect, it } from "vitest";
import { parseCharacter } from "./character";
import { parseLayout } from "./layout";

/** A part sheet that has eyes in the down view only. */
const twoViews = parseLayout({
  pxPerWorldPixel: 8,
  views: {
    down: { parts: [{ name: "body" }, { name: "eyes" }] },
    side: { parts: [{ name: "body" }] },
  },
});

describe("parseCharacter", () => {
  it("reads a new critter from data alone", () => {
    // A snail: one shell part that wiggles while idle and bobs while walking.
    // No code knows about shells.
    const layout = parseLayout({
      pxPerWorldPixel: 8,
      views: { down: { parts: [{ name: "shell" }] } },
    });

    const snail = parseCharacter(layout, {
      sprite: "critters/snail",
      animations: {
        idle: [{ motion: "wiggle", parts: ["shell"], size: 20, period: 2 }],
        walk: [
          {
            motion: "bob",
            parts: ["shell"],
            size: 0.5,
            period: 1,
            phase: 0.25,
          },
        ],
      },
    });

    expect(snail.sprite).toBe("critters/snail");
    expect(snail.layout).toBe(layout);
    expect(snail.idle).toEqual([
      {
        kind: "wiggle",
        parts: ["shell"],
        size: 20,
        period: 2,
        phase: 0,
        duration: 0,
      },
    ]);
    expect(snail.walk).toEqual([
      {
        kind: "bob",
        parts: ["shell"],
        size: 0.5,
        period: 1,
        phase: 0.25,
        duration: 0,
      },
    ]);
  });

  it("gives a critter without fight animations an empty swing, hurt and nap", () => {
    const { swing, hurt, nap } = parseCharacter(twoViews, {
      sprite: "test/two",
      animations: {
        idle: [{ motion: "breathe", size: 0.1, period: 2 }],
        walk: [{ motion: "bob", size: 1, period: 0.3 }],
      },
    });

    expect({ swing, hurt, nap }).toEqual({ swing: [], hurt: [], nap: [] });
  });

  it("reads swing, hurt and nap, where flatten needs no period and a part may be in one view only", () => {
    const { swing, hurt, nap } = parseCharacter(twoViews, {
      sprite: "test/two",
      animations: {
        idle: [],
        walk: [],
        swing: [{ motion: "lean", parts: ["body"], size: 15, period: 0.25 }],
        hurt: [{ motion: "flash", period: 0.2 }],
        nap: [{ motion: "flatten", parts: ["eyes"], size: 0.9 }],
      },
    });

    expect({ swing, hurt, nap }).toEqual({
      swing: [
        {
          kind: "lean",
          parts: ["body"],
          size: 15,
          period: 0.25,
          phase: 0,
          duration: 0,
        },
      ],
      hurt: [
        {
          kind: "flash",
          parts: [],
          size: 0,
          period: 0.2,
          phase: 0,
          duration: 0,
        },
      ],
      nap: [
        {
          kind: "flatten",
          parts: ["eyes"],
          size: 0.9,
          period: 0,
          phase: 0,
          duration: 0,
        },
      ],
    });
  });

  // The Go table's "broken JSON" row is not here: parseCharacter takes what
  // JSON.parse returned, so malformed text never reaches it.
  it.each<{ name: string; animations: object; want: string }>([
    {
      name: "an unknown motion",
      animations: { idle: [{ motion: "jump", period: 1 }], walk: [] },
      want: 'character data: idle motion 1: unknown motion "jump"',
    },
    {
      name: "a zero period",
      animations: { idle: [], walk: [{ motion: "bob", size: 1, period: 0 }] },
      want: "character data: walk motion 1: bob period 0 is not positive",
    },
    {
      name: "a negative period",
      animations: {
        idle: [],
        walk: [{ motion: "wiggle", size: 5, period: -1 }],
      },
      want: "character data: walk motion 1: wiggle period -1 is not positive",
    },
    {
      name: "a blink without a duration",
      animations: {
        idle: [{ motion: "blink", parts: ["eyes"], period: 4 }],
        walk: [],
      },
      want: "character data: idle motion 1: blink duration 0 is not positive and shorter than its period 4",
    },
    {
      name: "a blink as long as its period",
      animations: {
        idle: [{ motion: "blink", parts: ["eyes"], period: 4, duration: 4 }],
        walk: [],
      },
      want: "character data: idle motion 1: blink duration 4 is not positive and shorter than its period 4",
    },
    {
      name: "a part in no view",
      animations: {
        idle: [{ motion: "wiggle", parts: ["wing"], size: 5, period: 1 }],
        walk: [],
      },
      want: 'character data: idle motion 1: wiggle names part "wing", which no view has',
    },
    {
      name: "no walk",
      animations: { idle: [] },
      want: "character data has no walk animation",
    },
    {
      name: "no idle",
      animations: { walk: [] },
      want: "character data has no idle animation",
    },
    {
      name: "an unknown animation",
      animations: { idle: [], walk: [], wlak: [] },
      want: 'character data: unknown animation "wlak"',
    },
  ])("rejects data with $name", ({ animations, want }) => {
    expect(() => parseCharacter(twoViews, { animations })).toThrow(
      new Error(want),
    );
  });
});
