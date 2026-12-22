import { describe, expect, it } from "vitest";
import { GamepadReader, type GamepadSnapshot } from "./gamepad";

/** Each part of a diagonal direction of length 1. */
const D = 0.70710678;

const NOTHING = { move: { x: 0, y: 0 }, paw: false, backpack: false };

/** A standard gamepad with these buttons held and its left stick at (x, y). */
function pad(held: number[], x = 0, y = 0): GamepadSnapshot {
  const buttons = new Array<boolean>(17).fill(false);
  for (const button of held) {
    buttons[button] = true;
  }
  // The right stick is pushed too, which does nothing.
  return { mapping: "standard", buttons, axes: [x, y, -1, -1] };
}

it.each([
  ["d-pad up", [12], 0, 0, 0, -1],
  ["d-pad down", [13], 0, 0, 0, 1],
  ["d-pad left", [14], 0, 0, -1, 0],
  ["d-pad right", [15], 0, 0, 1, 0],
  ["d-pad up and right", [12, 15], 0, 0, D, -D],
  ["the stick mostly right", [], 0.9, 0.2, 1, 0],
  ["the stick down and left", [], -0.6, 0.5, -D, D],
  ["the stick resting off its middle", [], 0.1, -0.1, 0, 0],
  ["d-pad left against the stick right", [14], 1, 0, -1, 0],
  ["opposite d-pad buttons, with the stick up", [14, 15], 0, -1, 0, -1],
])("walks with %s", (_rule, held, x, y, wantX, wantY) => {
  const { move } = new GamepadReader().read([pad(held, x, y)]);

  expect(move.x).toBeCloseTo(wantX, 6);
  expect(move.y).toBeCloseTo(wantY, 6);
});

describe.each([
  ["A", 0, { ...NOTHING, paw: true }],
  ["Start", 9, { ...NOTHING, backpack: true }],
  ["Y", 3, { ...NOTHING, backpack: true }],
])("pressing %s", (_name, button, pressed) => {
  it("counts once per press, however long it is held", () => {
    const reader = new GamepadReader();

    expect(reader.read([pad([])])).toEqual(NOTHING);
    expect(reader.read([pad([button])])).toEqual(pressed);
    expect(reader.read([pad([button])])).toEqual(NOTHING);
    expect(reader.read([pad([])])).toEqual(NOTHING);
    expect(reader.read([pad([button])])).toEqual(pressed);
  });
});

it("ignores a gamepad whose buttons the browser does not know", () => {
  const reader = new GamepadReader();
  const unknown = { ...pad([0, 3, 9, 15], 1, 0), mapping: "" };

  expect(reader.read([unknown])).toEqual(NOTHING);
});

it("plays with the gamepad that is there when another place is empty", () => {
  const reader = new GamepadReader();

  expect(reader.read([null, pad([0, 15])])).toEqual({
    move: { x: 1, y: 0 },
    paw: true,
    backpack: false,
  });
  expect(reader.read([null, null])).toEqual(NOTHING);
});

it("hears each of two gamepads, and walks with the first that is pushed", () => {
  const reader = new GamepadReader();
  reader.read([pad([0]), pad([])]);

  // The first still holds A while the second presses it.
  expect(reader.read([pad([0], 0, 1), pad([0, 15])])).toEqual({
    move: { x: 0, y: 1 },
    paw: true,
    backpack: false,
  });
  expect(reader.read([pad([0]), pad([0, 15])])).toEqual({
    move: { x: 1, y: 0 },
    paw: false,
    backpack: false,
  });

  // The first lets go and presses both buttons again; the second is idle.
  reader.read([pad([]), pad([])]);
  expect(reader.read([pad([0, 9]), pad([])])).toEqual({
    move: { x: 0, y: 0 },
    paw: true,
    backpack: true,
  });
});
