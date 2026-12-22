import { describe, expect, it } from "vitest";
import { advanceSpin } from "./spin";

describe("advanceSpin", () => {
  it.each([
    { frames: 1, dtSeconds: 1 },
    { frames: 4, dtSeconds: 0.25 },
  ])(
    "turns a quarter turn in one second drawn as $frames frame(s)",
    ({ frames, dtSeconds }) => {
      let angle = 0;
      for (let i = 0; i < frames; i++) {
        angle = advanceSpin(angle, dtSeconds);
      }
      expect(angle).toBeCloseTo(Math.PI / 2, 10);
    },
  );

  it.each([
    {
      name: "past a full turn",
      from: 1.5 * Math.PI,
      dtSeconds: 2,
      want: 0.5 * Math.PI,
    },
    { name: "below zero", from: 0, dtSeconds: -1, want: 1.5 * Math.PI },
  ])("wraps an angle $name back into [0, 2π)", ({ from, dtSeconds, want }) => {
    expect(advanceSpin(from, dtSeconds)).toBeCloseTo(want, 10);
  });
});
