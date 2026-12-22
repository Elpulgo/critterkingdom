import { expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { type Commands, mergeMove, worldCommands } from "./commands";

const NONE = new Vec(0, 0);
const UP = new Vec(0, -1);
const LEFT = new Vec(-1, 0);
const RIGHT = new Vec(1, 0);

it.each([
  ["the keyboard wins over every other device", UP, LEFT, RIGHT, UP],
  ["the gamepad wins over the joystick", NONE, LEFT, RIGHT, LEFT],
  ["the joystick walks when it is alone", NONE, NONE, RIGHT, RIGHT],
])("%s", (_rule, keys, gamepad, joystick, want) => {
  expect(mergeMove(keys, gamepad, joystick)).toEqual(want);
});

it("keeps every command from the world while a screen is open, and only then", () => {
  const commands: Commands = {
    move: RIGHT,
    pointer: { point: new Vec(3, 2) },
    paw: true,
    backpack: true,
  };

  expect(worldCommands(commands, true)).toEqual({
    move: { x: 0, y: 0 },
    paw: false,
    backpack: false,
  });
  expect(worldCommands(commands, false)).toEqual({
    move: { x: 1, y: 0 },
    pointer: { point: { x: 3, y: 2 } },
    paw: true,
    backpack: true,
  });
});
