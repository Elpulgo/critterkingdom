import { describe, expect, it } from "vitest";
import { Typewriter } from "./typewriter";

/** 40 characters but 43 bytes: å and ä count as one character each. */
const line = "Hej på dig! Vill du ha en bulle här, då?";

describe("Typewriter", () => {
  it("types forty characters per second, counting Swedish letters as one", () => {
    const typewriter = new Typewriter(line);

    typewriter.update(0.5);
    expect(typewriter.visible()).toBe("Hej på dig! Vill du ");
    expect(typewriter.done()).toBe(false);

    typewriter.update(0.49);
    expect(typewriter.visible()).toBe(
      "Hej på dig! Vill du ha en bulle här, då",
    );

    typewriter.update(0.01);
    expect(typewriter.visible()).toBe(line);
    expect(typewriter.done()).toBe(true);
  });

  it("shows exactly twenty characters after half a second of ticks", () => {
    const typewriter = new Typewriter(line);

    for (let tick = 0; tick < 30; tick++) {
      typewriter.update(1 / 60);
    }

    expect(typewriter.visible()).toBe("Hej på dig! Vill du ");
  });
});
