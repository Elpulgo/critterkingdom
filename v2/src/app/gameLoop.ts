import {
  createFixedStepper,
  type FixedStepperOptions,
} from "../rules/fixedStep";

export interface GameLoopOptions extends FixedStepperOptions {
  /** Runs one tick of the rules. */
  update: () => void;
  /** Draws one frame, alpha of the way from the last tick to the next. */
  render: (alpha: number) => void;
  /** Asks for a call before the next repaint, as requestAnimationFrame does. */
  requestFrame: (callback: (nowMs: number) => void) => number;
  /** Takes back a request that requestFrame gave this number for. */
  cancelFrame: (request: number) => void;
}

export interface GameLoop {
  /** Starts the frames, without catching up on the time spent stopped. */
  start(): void;
  /** Stops all ticks and drawing. A frame that is under way finishes. */
  stop(): void;
  readonly running: boolean;
}

/**
 * Runs the rules in ticks of one fixed length and draws once per frame. The
 * loop is stopped until start() is called.
 */
export function createGameLoop({
  stepSeconds,
  maxFrameSeconds,
  update,
  render,
  requestFrame,
  cancelFrame,
}: GameLoopOptions): GameLoop {
  const stepper = createFixedStepper({ stepSeconds, maxFrameSeconds });
  let pendingRequest: number | undefined;
  let lastFrameMs: number | undefined;

  function frame(nowMs: number) {
    // Asked for first, so that update or render can stop the loop.
    pendingRequest = requestFrame(frame);

    const elapsedSeconds = (nowMs - (lastFrameMs ?? nowMs)) / 1000;
    lastFrameMs = nowMs;

    const { steps, alpha } = stepper.advance(elapsedSeconds);
    for (let i = 0; i < steps; i++) {
      update();
    }
    render(alpha);
  }

  return {
    start() {
      if (pendingRequest === undefined) {
        lastFrameMs = undefined;
        pendingRequest = requestFrame(frame);
      }
    },
    stop() {
      if (pendingRequest !== undefined) {
        cancelFrame(pendingRequest);
        pendingRequest = undefined;
      }
    },
    get running() {
      return pendingRequest !== undefined;
    },
  };
}
