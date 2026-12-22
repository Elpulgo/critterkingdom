import { describe, expect, it } from "vitest";
import { createFrameMeter } from "./frameMeter";

describe("createFrameMeter", () => {
  it("reads frames 20 ms apart as 50 frames a second", () => {
    const meter = createFrameMeter();
    for (let nowMs = 3000; nowMs <= 4000; nowMs += 20) {
      meter.addFrame(nowMs);
    }

    expect(meter.read()).toEqual({ framesPerSecond: 50, frameMs: 20 });
  });

  it("forgets the old rate half a second after the rate changes", () => {
    const meter = createFrameMeter();
    for (let nowMs = 0; nowMs < 1000; nowMs += 20) {
      meter.addFrame(nowMs);
    }
    for (let nowMs = 1000; nowMs <= 1500; nowMs += 10) {
      meter.addFrame(nowMs);
    }

    expect(meter.read()).toEqual({ framesPerSecond: 100, frameMs: 10 });
  });

  it.each([
    { frames: "no frame", times: [] },
    { frames: "one frame", times: [1000] },
    { frames: "one frame after a long pause", times: [1000, 1020, 9000] },
    { frames: "two frames at the same time", times: [1000, 1000] },
  ])("reads 0 frames a second after $frames", ({ times }) => {
    const meter = createFrameMeter();
    times.forEach((nowMs) => meter.addFrame(nowMs));

    expect(meter.read()).toEqual({ framesPerSecond: 0, frameMs: 0 });
  });
});
