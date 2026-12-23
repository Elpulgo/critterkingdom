import { describe, expect, it } from "vitest";
import { Fade } from "./transition";

/** One tick at 60 ticks per second; the picture fades out in 12 of them. */
const TICK = 1 / 60;

function run(fade: Fade, ticks: number, dtSeconds = TICK): void {
  for (let i = 0; i < ticks; i++) {
    fade.update(dtSeconds);
  }
}

/** A fade whose picture has just become fully covered. */
function coveredFade(): Fade {
  const fade = new Fade();
  fade.start();
  run(fade, 12);
  return fade;
}

describe("Fade", () => {
  it("covers the picture softly in 0.2 s and uncovers it in another 0.2 s", () => {
    const fade = new Fade();
    run(fade, 3);
    expect(fade.opacity()).toBe(0);
    expect(fade.over()).toBe(true);

    fade.start();
    expect(fade.over()).toBe(false);
    for (const opacity of [0.15625, 0.5, 0.84375, 1]) {
      expect(fade.covered()).toBe(false);
      run(fade, 3);
      expect(fade.opacity()).toBeCloseTo(opacity, 9);
    }
    expect(fade.covered()).toBe(true);

    fade.ready();
    for (const opacity of [0.84375, 0.5, 0.15625, 0]) {
      expect(fade.over()).toBe(false);
      run(fade, 3);
      expect(fade.opacity()).toBeCloseTo(opacity, 9);
      expect(fade.covered()).toBe(false);
    }
    expect(fade.over()).toBe(true);
  });

  it("keeps the picture covered until the next map is ready, however long that takes", () => {
    const fade = coveredFade();
    for (let tick = 0; tick < 600; tick++) {
      fade.update(TICK);
      expect(fade.covered()).toBe(true);
      expect(fade.opacity()).toBe(1);
    }

    fade.ready();
    fade.update(TICK);
    expect(fade.covered()).toBe(false);
    expect(fade.opacity()).toBeLessThan(1);
  });

  it("covers the picture fully first when the next map is ready early", () => {
    const fade = new Fade();
    fade.start();
    fade.ready();
    run(fade, 6);
    expect(fade.opacity()).toBeCloseTo(0.5, 9);
    run(fade, 6);
    expect(fade.covered()).toBe(true);
    expect(fade.opacity()).toBe(1);

    run(fade, 12);
    expect(fade.over()).toBe(true);
  });

  it.each([
    { ticks: 12, dtSeconds: 1 / 60 },
    { ticks: 20, dtSeconds: 0.01 },
  ])(
    "ends both ways after $ticks ticks that add up to 0.2 s, whatever the rounding",
    ({ ticks, dtSeconds }) => {
      const fade = new Fade();
      fade.start();
      run(fade, ticks, dtSeconds);
      expect(fade.covered()).toBe(true);

      fade.ready();
      run(fade, ticks, dtSeconds);
      expect(fade.over()).toBe(true);
      expect(fade.opacity()).toBe(0);
    },
  );

  it("covers the picture again without a jump when the player leaves during the fade-in", () => {
    const fade = coveredFade();
    fade.ready();
    run(fade, 6);

    fade.start();
    expect(fade.opacity()).toBeCloseTo(0.5, 9);
    run(fade, 6);
    expect(fade.covered()).toBe(true);
    run(fade, 60);
    expect(fade.covered()).toBe(true);
  });
});
