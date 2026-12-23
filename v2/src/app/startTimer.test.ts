import { describe, expect, it } from "vitest";
import { createStartTimer } from "./startTimer";

describe("createStartTimer", () => {
  it("leaves the player's wait before the press out of the first-frame time", () => {
    const timer = createStartTimer();
    timer.ready(1200);
    timer.pressed(5000);
    timer.firstFrame(5180);

    expect(timer.read()).toEqual({ readyMs: 1200, firstFrameMs: 180 });
  });

  it("knows each time once it has happened, and keeps it in later frames", () => {
    const timer = createStartTimer();
    expect(timer.read()).toEqual({
      readyMs: undefined,
      firstFrameMs: undefined,
    });

    timer.ready(1200);
    timer.pressed(5000);
    expect(timer.read()).toEqual({ readyMs: 1200, firstFrameMs: undefined });

    timer.firstFrame(5180);
    timer.firstFrame(5196);
    expect(timer.read()).toEqual({ readyMs: 1200, firstFrameMs: 180 });
  });
});
