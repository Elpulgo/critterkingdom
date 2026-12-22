import { expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { mergeMove } from "./commands";

const NONE = new Vec(0, 0);
const UP = new Vec(0, -1);
const LEFT = new Vec(-1, 0);
const RIGHT = new Vec(1, 0);

it.each([
  ["the keyboard wins over every other device", UP, LEFT, RIGHT, UP],
  ["the gamepad wins over the joystick", NONE, LEFT, RIGHT, LEFT],
  ["the joystick walks when it is alone", NONE, NONE, RIGHT, RIGHT],
  ["no device stands still", NONE, NONE, NONE, NONE],
])("%s", (_rule, keys, gamepad, joystick, want) => {
  expect(mergeMove(keys, gamepad, joystick)).toEqual(want);
});
