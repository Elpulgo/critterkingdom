import { expect, it } from "vitest";
import { Vec } from "../../rules/geom/geom";
import type { TapTarget } from "../../rules/input/commands";
import { createInput, type InputOptions } from "./input";

const STILL = { x: 0, y: 0 };
const RIGHT = { x: 1, y: 0 };
const LEFT = { x: -1, y: 0 };

/** The button and axis numbers of the standard gamepad mapping. */
const A = 0;
const START = 9;
const D_PAD_LEFT = 14;

const VILLAGER: TapTarget = {
  id: "baker",
  kind: "villager",
  pos: new Vec(3, 2),
};

/** Stands in for the browser's canvas, 1000 by 600 CSS pixels. */
class TestCanvas extends EventTarget {
  readonly clientWidth = 1000;
  readonly clientHeight = 600;
  setPointerCapture() {}
}

/** Stands in for the browser's Gamepad, with the given buttons held. */
function gamepadHolding(...held: number[]) {
  return {
    mapping: "standard",
    buttons: Array.from({ length: 17 }, (_, i) => ({
      pressed: held.includes(i),
    })),
    axes: [0, 0, 0, 0],
  };
}

/** The input of a page that the test sends events to. */
function createTestPage(options: Partial<InputOptions> = {}) {
  const canvas = new TestCanvas();
  const page = new EventTarget();
  const input = createInput({
    canvas,
    page,
    getGamepads: () => [],
    // One cell is 100 pixels here, and the villager stands around (300, 200).
    pick: (x, y) => ({
      point: new Vec(x / 100, y / 100),
      target: x === 300 && y === 200 ? VILLAGER : undefined,
    }),
    touchPad: false,
    ...options,
  });

  function send(target: EventTarget, type: string, fields: object = {}) {
    const event = new Event(type, { cancelable: true });
    target.dispatchEvent(Object.assign(event, fields));
    return event;
  }

  return {
    input,
    key: (type: "keydown" | "keyup", code: string, fields: object = {}) =>
      send(page, type, { code, ...fields }),
    blur: () => send(page, "blur"),
    touch: (type: string, x: number, y: number) =>
      send(canvas, type, {
        pointerId: 5,
        pointerType: "touch",
        button: type === "pointermove" ? -1 : 0,
        clientX: x,
        clientY: y,
      }),
    mouse: (type: string, button: number, buttons: number) =>
      send(canvas, type, {
        pointerId: 1,
        pointerType: "mouse",
        button,
        buttons,
        clientX: 600,
        clientY: 200,
      }),
  };
}

it("walks right while D is held", () => {
  const { input, key } = createTestPage();

  key("keydown", "KeyD");
  expect(input.read()).toEqual({ move: RIGHT, paw: false, backpack: false });
  expect(input.read().move).toEqual(RIGHT);

  key("keyup", "KeyD");
  expect(input.read().move).toEqual(STILL);
});

it.each(["pointerup", "pointercancel"])(
  "points at the ground or the target under a finger until %s",
  (lift) => {
    const { input, touch } = createTestPage();

    touch("pointerdown", 300, 200);
    expect(input.read()).toEqual({
      move: STILL,
      pointer: { point: { x: 3, y: 2 }, target: VILLAGER },
      paw: false,
      backpack: false,
    });
    touch("pointermove", 450, 100);
    expect(input.read().pointer).toEqual({ point: { x: 4.5, y: 1 } });

    touch(lift, 450, 100);
    expect(input.read().pointer).toBeUndefined();
  },
);

it("walks to a quick tap that begins and ends between two ticks, once", () => {
  const { input, touch } = createTestPage();

  touch("pointerdown", 450, 100);
  touch("pointerup", 450, 100);
  // Drawing a frame before the tick asks where the joystick is.
  input.pad();

  expect(input.read().pointer).toEqual({ point: { x: 4.5, y: 1 } });
  expect(input.read().pointer).toBeUndefined();
});

it("points nowhere when there is no ground under the finger", () => {
  const { input, touch } = createTestPage({ pick: () => undefined });

  touch("pointerdown", 300, 200);

  expect(input.read().pointer).toBeUndefined();
});

it("points with the left mouse button only, also while the right one is held", () => {
  const { input, mouse } = createTestPage();

  mouse("pointerdown", 2, 2);
  expect(input.read().pointer).toBeUndefined();

  // The browser reports a second button as a move.
  mouse("pointermove", 0, 3);
  expect(input.read().pointer).toEqual({ point: { x: 6, y: 2 } });
  mouse("pointermove", 0, 2);
  expect(input.read().pointer).toBeUndefined();
});

it("steers with a finger on the left half when the joystick is on", () => {
  const { input, touch } = createTestPage({ touchPad: true });
  expect(input.pad()).toBeUndefined();

  touch("pointerdown", 499, 300);
  touch("pointermove", 531, 300);

  expect(input.read()).toEqual({ move: RIGHT, paw: false, backpack: false });
  expect(input.pad()).toEqual({
    centre: { x: 499, y: 300 },
    knob: { x: 531, y: 300 },
  });
});

it("lets the keyboard win over a gamepad", () => {
  const { input, key } = createTestPage({
    getGamepads: () => [null, gamepadHolding(D_PAD_LEFT)],
  });
  expect(input.read().move).toEqual(LEFT);

  key("keydown", "ArrowRight");

  expect(input.read().move).toEqual(RIGHT);
});

it.each([
  ["A for the paw", A, { paw: true, backpack: false }],
  ["Start for the backpack", START, { paw: false, backpack: true }],
])("counts a press of %s once on a gamepad", (_press, button, seen) => {
  // Some browsers keep changing the same gamepad object.
  const gamepad = gamepadHolding();
  const { input } = createTestPage({ getGamepads: () => [gamepad] });
  expect(input.read()).toEqual({ move: STILL, paw: false, backpack: false });

  gamepad.buttons[button].pressed = true;

  expect(input.read()).toEqual({ move: STILL, ...seen });
  expect(input.read()).toEqual({ move: STILL, paw: false, backpack: false });
});

it.each([
  ["paw", { paw: true, backpack: false }],
  ["backpack", { paw: false, backpack: true }],
] as const)(
  "counts a press of the %s button on the screen once",
  (command, seen) => {
    const { input } = createTestPage();

    input.press(command);

    expect(input.read()).toEqual({ move: STILL, ...seen });
    expect(input.read()).toEqual({ move: STILL, paw: false, backpack: false });
  },
);

it.each([
  ["Tab", { paw: false, backpack: true }],
  ["Space", { paw: true, backpack: false }],
])("keeps %s, a key of the game, from the browser", (code, seen) => {
  const { input, key } = createTestPage();

  expect(key("keydown", code).defaultPrevented).toBe(true);

  expect(input.read()).toEqual({ move: STILL, ...seen });
});

it.each([
  ["Q, which the game does not use", "KeyQ", {}],
  ["Ctrl+S", "KeyS", { ctrlKey: true }],
  ["Cmd+S", "KeyS", { metaKey: true }],
  ["Alt+Left", "ArrowLeft", { altKey: true }],
])("leaves %s to the browser", (_keys, code, modifiers) => {
  const { input, key } = createTestPage();

  expect(key("keydown", code, modifiers).defaultPrevented).toBe(false);

  expect(input.read()).toEqual({ move: STILL, paw: false, backpack: false });
});

it.each([
  ["Tab", { paw: false, backpack: true }],
  ["Space", { paw: true, backpack: false }],
  ["Enter", { paw: true, backpack: false }],
])(
  "leaves %s to an open screen, and takes it once it is closed",
  (code, seen) => {
    let screenOpen = true;
    const { input, key } = createTestPage({ worldHasInput: () => !screenOpen });

    expect(key("keydown", code).defaultPrevented).toBe(false);
    // This press closes the screen before the next tick.
    screenOpen = false;
    key("keyup", code);
    expect(input.read()).toEqual({ move: STILL, paw: false, backpack: false });

    expect(key("keydown", code).defaultPrevented).toBe(true);
    expect(input.read()).toEqual({ move: STILL, ...seen });
  },
);

it("forgets a quick tap that no tick has seen when the page loses the focus", () => {
  const { input, touch, blur } = createTestPage();
  touch("pointerdown", 450, 100);
  touch("pointerup", 450, 100);

  blur();

  expect(input.read().pointer).toBeUndefined();
});

it("forgets held keys and fingers when the page loses the focus", () => {
  const { input, key, touch, blur } = createTestPage();
  key("keydown", "KeyD");
  touch("pointerdown", 300, 200);

  blur();

  expect(input.read()).toEqual({ move: STILL, paw: false, backpack: false });
});
