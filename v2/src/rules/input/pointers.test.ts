import { describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { PointerControls } from "./pointers";

const SCREEN = new Vec(1000, 600);
const STILL = { x: 0, y: 0 };
const RIGHT = { x: 1, y: 0 };

/** The first finger on the screen, the second, and the mouse. */
const FIRST = 1;
const SECOND = 2;
const MOUSE = 3;

/** Where a finger lands to steer, and 0.9 of full tilt to the right of it. */
const LEFT_HALF = new Vec(100, 500);
const SLID_RIGHT = new Vec(157.6, 500);
const WORLD = new Vec(600, 200);

function withPad(on: boolean): PointerControls {
  const controls = new PointerControls();
  controls.setPad(on);
  return controls;
}

/** Controls with the joystick on and a finger that steers to the right. */
function steeringRight(): PointerControls {
  const controls = withPad(true);
  controls.down(FIRST, "touch", LEFT_HALF, SCREEN);
  controls.move(FIRST, SLID_RIGHT);
  return controls;
}

it("walks to the newest finger, and to the older one again when that lifts", () => {
  const controls = new PointerControls();
  // The browser may give the newer finger the lower id.
  controls.down(SECOND, "touch", WORLD, SCREEN);
  expect(controls.read()).toEqual({ move: STILL, point: { x: 600, y: 200 } });

  controls.down(FIRST, "touch", new Vec(700, 300), SCREEN);
  controls.move(SECOND, new Vec(620, 200));
  expect(controls.read().point).toEqual({ x: 700, y: 300 });

  controls.up(FIRST);
  expect(controls.read().point).toEqual({ x: 620, y: 200 });

  controls.up(SECOND);
  expect(controls.read()).toEqual({ move: STILL });
});

it("walks to a finger rather than to the mouse, whichever came last", () => {
  const controls = new PointerControls();
  controls.down(FIRST, "touch", WORLD, SCREEN);
  controls.down(MOUSE, "mouse", new Vec(300, 100), SCREEN);
  expect(controls.read().point).toEqual({ x: 600, y: 200 });

  controls.up(FIRST);
  expect(controls.read().point).toEqual({ x: 300, y: 100 });
});

it("does not walk to a mouse whose button is not held", () => {
  const controls = new PointerControls();

  controls.move(MOUSE, WORLD);

  expect(controls.read()).toEqual({ move: STILL });
});

it("walks to where a quick click was, not to where the mouse moved on to", () => {
  const controls = new PointerControls();
  controls.down(MOUSE, "mouse", WORLD, SCREEN);
  controls.up(MOUSE);
  controls.move(MOUSE, new Vec(700, 300));

  expect(controls.read()).toEqual({ move: STILL, point: { x: 600, y: 200 } });
  expect(controls.read()).toEqual({ move: STILL });
});

describe("a pointer that lands and slides right", () => {
  it.each([
    ["steers on the left half with the joystick", true, "touch", 100, true],
    ["walks there on the left half without it", false, "touch", 100, false],
    ["steers just left of the middle", true, "touch", 499, true],
    ["walks there from the middle on", true, "touch", 500, false],
    ["walks there when it is the mouse", true, "mouse", 100, false],
  ] as const)("%s", (_rule, padOn, kind, x, steers) => {
    const controls = withPad(padOn);
    controls.down(FIRST, kind, new Vec(x, 500), SCREEN);
    controls.move(FIRST, new Vec(x + 58, 500));

    const { move, point } = controls.read();

    expect(move).toEqual(steers ? RIGHT : STILL);
    expect(point).toEqual(steers ? undefined : { x: x + 58, y: 500 });
  });
});

it.each([
  ["does not steer yet after sliding 15 pixels", 15, STILL],
  ["steers after sliding 16 pixels, a quarter of full tilt", 16, RIGHT],
])("a finger on the joystick %s", (_rule, slide, want) => {
  const controls = withPad(true);
  controls.down(FIRST, "touch", LEFT_HALF, SCREEN);
  controls.move(FIRST, LEFT_HALF.add(new Vec(slide, 0)));

  expect(controls.read().move).toEqual(want);
});

it("shows the joystick where the finger landed, with a knob that stays on it", () => {
  const controls = withPad(true);
  expect(controls.pad()).toBeUndefined();

  controls.down(FIRST, "touch", LEFT_HALF, SCREEN);
  controls.move(FIRST, new Vec(130, 460));
  expect(controls.pad()).toEqual({
    centre: { x: 100, y: 500 },
    knob: { x: 130, y: 460 },
  });

  // 300 pixels up is held back to the joystick's 64.
  controls.move(FIRST, new Vec(100, 200));
  expect(controls.pad()).toEqual({
    centre: { x: 100, y: 500 },
    knob: { x: 100, y: 436 },
  });

  controls.up(FIRST);
  expect(controls.pad()).toBeUndefined();
});

it("ignores a second finger on the left half until it lifts", () => {
  const controls = steeringRight();

  controls.down(SECOND, "touch", new Vec(200, 300), SCREEN);
  controls.move(SECOND, new Vec(200, 200));
  expect(controls.read().move).toEqual(RIGHT);
  expect(controls.read().point).toBeUndefined();

  // It does not take over when the steering finger lifts.
  controls.up(FIRST);
  expect(controls.read()).toEqual({ move: STILL });

  controls.up(SECOND);
  controls.down(SECOND, "touch", LEFT_HALF, SCREEN);
  controls.move(SECOND, SLID_RIGHT);
  expect(controls.read().move).toEqual(RIGHT);
});

it("points with a finger on the right half while another steers", () => {
  const controls = steeringRight();
  controls.down(SECOND, "touch", WORLD, SCREEN);

  // It goes on pointing when it slides onto the left half.
  controls.move(SECOND, new Vec(300, 200));

  expect(controls.read()).toMatchObject({
    move: RIGHT,
    point: { x: 300, y: 200 },
  });
});

it("stops a steering finger for good when the joystick is turned off", () => {
  const controls = steeringRight();
  // Turning it on when it is on already changes nothing.
  controls.setPad(true);
  expect(controls.read().move).toEqual(RIGHT);

  controls.setPad(false);
  expect(controls.read()).toEqual({ move: STILL });

  controls.setPad(true);
  expect(controls.read()).toEqual({ move: STILL });

  controls.setPad(false);
  controls.up(FIRST);
  controls.down(SECOND, "touch", LEFT_HALF, SCREEN);
  expect(controls.read()).toEqual({ move: STILL, point: { x: 100, y: 500 } });
});

it("forgets every held pointer when it is cleared, but not the joystick", () => {
  const controls = steeringRight();
  controls.down(SECOND, "touch", WORLD, SCREEN);
  controls.down(MOUSE, "mouse", WORLD, SCREEN);

  controls.clear();
  controls.move(FIRST, SLID_RIGHT);
  expect(controls.read()).toEqual({ move: STILL });

  controls.down(FIRST, "touch", LEFT_HALF, SCREEN);
  controls.move(FIRST, SLID_RIGHT);
  expect(controls.read().move).toEqual(RIGHT);
});
