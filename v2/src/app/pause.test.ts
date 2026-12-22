import { describe, expect, it } from "vitest";
import { createGameLoop } from "./gameLoop";
import { audioPauseTarget, createPauseController } from "./pause";

/** The game loop and the audio of a page that the test hides and unfocuses. */
function createTestPage({ hidden = false } = {}) {
  const page = { document: new EventTarget(), window: new EventTarget() };

  // Stands in for the browser's animation frames.
  const pendingFrames = new Set<number>();
  let lastRequest = 0;
  const loop = createGameLoop({
    stepSeconds: 1 / 60,
    maxFrameSeconds: 0.1,
    update: () => {},
    render: () => {},
    requestFrame() {
      pendingFrames.add(++lastRequest);
      return lastRequest;
    },
    cancelFrame: (request) => pendingFrames.delete(request),
  });

  // Stands in for the browser's audio output.
  const audioCalls: string[] = [];
  const audioContext = {
    suspend: async () => void audioCalls.push("suspend"),
    resume: async () => void audioCalls.push("resume"),
  };

  const stopListening = createPauseController({
    page,
    isHidden: () => hidden,
    targets: [
      { pause: () => loop.stop(), resume: () => loop.start() },
      audioPauseTarget(audioContext),
    ],
  });

  return {
    pendingFrames,
    audioCalls,
    stopListening,
    setHidden(value: boolean) {
      hidden = value;
      page.document.dispatchEvent(new Event("visibilitychange"));
    },
    blur: () => page.window.dispatchEvent(new Event("blur")),
    focus: () => page.window.dispatchEvent(new Event("focus")),
  };
}

describe("createPauseController", () => {
  it("stops the frames and the audio while the page is hidden", () => {
    const { pendingFrames, audioCalls, setHidden } = createTestPage();
    expect(pendingFrames.size).toBe(1);
    expect(audioCalls).toEqual(["resume"]);

    setHidden(true);
    expect(pendingFrames.size).toBe(0);
    expect(audioCalls).toEqual(["resume", "suspend"]);

    setHidden(false);
    expect(pendingFrames.size).toBe(1);
    expect(audioCalls).toEqual(["resume", "suspend", "resume"]);
  });

  it("does not start a page that opens hidden until it is shown", () => {
    const { pendingFrames, audioCalls, setHidden } = createTestPage({
      hidden: true,
    });
    expect(pendingFrames.size).toBe(0);
    expect(audioCalls).toEqual(["suspend"]);

    setHidden(false);
    expect(pendingFrames.size).toBe(1);
    expect(audioCalls).toEqual(["suspend", "resume"]);
  });

  it("pauses without the focus, and resumes on focus only if the page is visible", () => {
    const { pendingFrames, setHidden, blur, focus } = createTestPage();

    blur();
    expect(pendingFrames.size).toBe(0);
    focus();
    expect(pendingFrames.size).toBe(1);

    setHidden(true);
    focus();
    expect(pendingFrames.size).toBe(0);
  });

  it("pauses once and resumes once when the page loses the focus and is then hidden", () => {
    const { audioCalls, setHidden, blur, focus } = createTestPage();
    audioCalls.length = 0;

    blur();
    setHidden(true);
    expect(audioCalls).toEqual(["suspend"]);

    setHidden(false);
    expect(audioCalls).toEqual(["suspend"]);
    focus();
    expect(audioCalls).toEqual(["suspend", "resume"]);
  });

  it("leaves the game alone once it has stopped listening", () => {
    const { pendingFrames, stopListening, setHidden, blur } = createTestPage();

    stopListening();
    blur();
    setHidden(true);

    expect(pendingFrames.size).toBe(1);
  });
});
