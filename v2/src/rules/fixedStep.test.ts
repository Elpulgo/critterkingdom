import { describe, expect, it } from "vitest";
import { createFixedStepper } from "./fixedStep";
import { TICKS_PER_SECOND } from "./tick";

function createStepper() {
  return createFixedStepper({
    stepSeconds: 1 / TICKS_PER_SECOND,
    maxFrameSeconds: 0.1,
  });
}

describe("createFixedStepper", () => {
  it.each([{ frames: 30 }, { frames: 60 }, { frames: 144 }])(
    "runs 60 ticks in one second drawn as $frames frames",
    ({ frames }) => {
      const stepper = createStepper();
      let ticks = 0;
      for (let i = 0; i < frames; i++) {
        const { steps, alpha } = stepper.advance(1 / frames);
        ticks += steps;
        expect(alpha).toBeGreaterThanOrEqual(0);
        expect(alpha).toBeLessThan(1);
      }
      expect(ticks).toBe(60);
    },
  );

  it("runs no tick for half a tick of time, and is then halfway to the next", () => {
    const { steps, alpha } = createStepper().advance(1 / 120);
    expect(steps).toBe(0);
    expect(alpha).toBeCloseTo(0.5, 10);
  });

  it("catches up at most 0.1 s, or 6 ticks, after a frame of 5 seconds", () => {
    expect(createStepper().advance(5).steps).toBe(6);
  });
});
