import { describe, expect, it } from "vitest";
import { createGameLoop } from "./gameLoop";

/** A loop of 60 ticks a second, with frames that the test runs by hand. */
function createTestLoop() {
  // Stands in for the browser's clock and its animation frames.
  const pendingFrames = new Map<number, (nowMs: number) => void>();
  let lastRequest = 0;

  let tickCount = 0;
  const drawnAlphas: number[] = [];
  const loop = createGameLoop({
    stepSeconds: 1 / 60,
    maxFrameSeconds: 0.1,
    update: () => tickCount++,
    render: (alpha) => drawnAlphas.push(alpha),
    requestFrame(callback) {
      pendingFrames.set(++lastRequest, callback);
      return lastRequest;
    },
    cancelFrame: (request) => pendingFrames.delete(request),
  });

  /** Runs the pending frames and returns what they did. */
  function runFrame(nowMs: number) {
    const callbacks = [...pendingFrames.values()];
    pendingFrames.clear();
    const ticksBefore = tickCount;
    const rendersBefore = drawnAlphas.length;
    callbacks.forEach((callback) => callback(nowMs));
    return {
      ticks: tickCount - ticksBefore,
      renders: drawnAlphas.length - rendersBefore,
    };
  }

  return { loop, pendingFrames, drawnAlphas, runFrame };
}

describe("createGameLoop", () => {
  it.each([
    { framesPerSecond: 30, ticks: [0, 2, 2, 2, 2] },
    { framesPerSecond: 120, ticks: [0, 0, 1, 0, 1] },
  ])(
    "keeps 60 ticks a second at $framesPerSecond frames a second, and draws every frame once",
    ({ framesPerSecond, ticks }) => {
      const { loop, runFrame } = createTestLoop();
      loop.start();

      const frames = ticks.map((_, i) =>
        runFrame(5000 + (i * 1000) / framesPerSecond),
      );

      expect(frames).toEqual(ticks.map((ticks) => ({ ticks, renders: 1 })));
    },
  );

  it("runs no tick and draws nothing once stopped", () => {
    const { loop, pendingFrames, runFrame } = createTestLoop();
    loop.start();
    runFrame(0);

    loop.stop();

    expect(loop.running).toBe(false);
    expect(pendingFrames.size).toBe(0);
    expect(runFrame(100)).toEqual({ ticks: 0, renders: 0 });
  });

  it("goes on from where it was after 10 seconds stopped, without catching up", () => {
    const { loop, drawnAlphas, runFrame } = createTestLoop();
    loop.start();
    runFrame(0);
    runFrame(1000 / 120);
    expect(drawnAlphas.at(-1)).toBeCloseTo(0.5, 10);
    loop.stop();

    loop.start();

    expect(runFrame(10_000)).toEqual({ ticks: 0, renders: 1 });
    expect(drawnAlphas.at(-1)).toBeCloseTo(0.5, 10);
    expect(runFrame(10_050)).toEqual({ ticks: 3, renders: 1 });
  });

  it("does not run at double speed when started twice", () => {
    const { loop, runFrame } = createTestLoop();
    loop.start();
    loop.start();

    runFrame(0);

    expect(runFrame(50)).toEqual({ ticks: 3, renders: 1 });
  });
});
