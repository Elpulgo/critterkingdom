import { describe, expect, it } from "vitest";
import { KeyboardState } from "./keyboard";

/** Each part of a diagonal direction of length 1. */
const D = 0.70710678;

/** A keyboard on which the keys were pressed, in order, and are still held. */
function holding(...codes: string[]): KeyboardState {
  const keyboard = new KeyboardState();
  for (const code of codes) {
    keyboard.down(code, false);
  }
  return keyboard;
}

describe("walking with the keys", () => {
  it.each([
    [["ArrowUp"], 0, -1],
    [["ArrowDown"], 0, 1],
    [["ArrowLeft"], -1, 0],
    [["ArrowRight"], 1, 0],
    [["KeyW"], 0, -1],
    [["KeyS"], 0, 1],
    [["KeyA"], -1, 0],
    [["KeyD"], 1, 0],
    // A diagonal is as fast as a straight line.
    [["ArrowUp", "ArrowRight"], D, -D],
    [["ArrowDown", "ArrowRight"], D, D],
    [["KeyS", "KeyA"], -D, D],
    [["KeyW", "ArrowLeft"], -D, -D],
    // Both keys for one direction are no faster than one.
    [["ArrowRight", "KeyD"], 1, 0],
    // Opposite keys cancel each other out.
    [["ArrowLeft", "ArrowRight"], 0, 0],
    [["KeyW", "ArrowDown"], 0, 0],
    [["ArrowLeft", "ArrowRight", "ArrowDown"], 0, 1],
    // Other keys do not walk.
    [["KeyQ", "Space", "Tab"], 0, 0],
  ])("holding %j walks along (%d, %d)", (codes, wantX, wantY) => {
    const { move } = holding(...codes).read();

    expect(move.x).toBeCloseTo(wantX, 6);
    expect(move.y).toBeCloseTo(wantY, 6);
  });

  it("walks for as long as the key is held", () => {
    const keyboard = holding("KeyD");

    expect(keyboard.read().move).toEqual({ x: 1, y: 0 });
    expect(keyboard.read().move).toEqual({ x: 1, y: 0 });

    keyboard.up("KeyD");
    expect(keyboard.read().move).toEqual({ x: 0, y: 0 });
  });
});

describe.each([
  ["Space", { paw: true, backpack: false }],
  ["Enter", { paw: true, backpack: false }],
  ["KeyE", { paw: true, backpack: false }],
  ["Escape", { paw: false, backpack: true }],
  ["Tab", { paw: false, backpack: true }],
])("pressing %s", (code, pressed) => {
  const nothing = { paw: false, backpack: false };

  it("counts once, however long the key is held and repeats", () => {
    const keyboard = holding(code);

    expect(keyboard.read()).toMatchObject(pressed);

    keyboard.down(code, true);
    expect(keyboard.read()).toMatchObject(nothing);
  });

  it("counts when the key is let go before the tick, and again when pressed again", () => {
    const keyboard = holding(code);
    keyboard.up(code);

    expect(keyboard.read()).toMatchObject(pressed);
    expect(keyboard.read()).toMatchObject(nothing);

    keyboard.down(code, false);
    expect(keyboard.read()).toMatchObject(pressed);
  });
});

it("does not count a second key-down of a key that was never let go", () => {
  const keyboard = holding("Space");
  keyboard.read();

  keyboard.down("Space", false);

  expect(keyboard.read().paw).toBe(false);
});

it("forgets held keys and unread presses when it is cleared", () => {
  const keyboard = holding("KeyD", "Space", "Tab");

  keyboard.clear();

  expect(keyboard.read()).toEqual({
    move: { x: 0, y: 0 },
    paw: false,
    backpack: false,
  });
});

it("ignores the repeats of a key that is still down after a clear", () => {
  const keyboard = holding("Space");
  keyboard.clear();

  keyboard.down("Space", true);

  expect(keyboard.read().paw).toBe(false);
});
