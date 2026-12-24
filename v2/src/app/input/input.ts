import { Vec } from "../../rules/geom/geom";
import { type Commands, mergeMove } from "../../rules/input/commands";
import { GamepadReader } from "../../rules/input/gamepad";
import { isGameKey, KeyboardState } from "../../rules/input/keyboard";
import { type PadPicture, PointerControls } from "../../rules/input/pointers";

/** MouseEvent.button for the left button, and its bit in MouseEvent.buttons. */
const LEFT_BUTTON = 0;
const LEFT_BUTTON_BIT = 1;

export interface InputOptions {
  /** Shows the world and covers the page, so both have the same coordinates. */
  canvas: EventTarget &
    Pick<
      HTMLCanvasElement,
      "clientWidth" | "clientHeight" | "setPointerCapture"
    >;
  /** Where the keys and the loss of the focus come from: the browser's window. */
  page: EventTarget;
  /** The gamepads of this moment, as navigator.getGamepads() gives them. */
  getGamepads: () => readonly (GamepadState | null)[];
  /**
   * Finds what is under a point of the canvas, in CSS pixels from its top left
   * corner: undefined where there is no ground.
   */
  pick: (x: number, y: number) => Commands["pointer"];
  /**
   * Whether the joystick is on from the start, as setTouchPad turns it on; off
   * when this is left out.
   */
  touchPad?: boolean;
  /**
   * Whether keys are for the world, which they are when this is left out. While
   * it returns false, as when a screen is open, the browser keeps the keys that
   * go down, so that Tab, Space and Enter work in that screen.
   */
  worldHasInput?: () => boolean;
}

/** The parts of the browser's Gamepad that the game reads. */
interface GamepadState {
  readonly mapping: string;
  readonly buttons: readonly { readonly pressed: boolean }[];
  readonly axes: readonly number[];
}

/** The player's input from every device. */
export interface Input {
  /**
   * What the player asks for during one tick. Call it once per tick: each press
   * of paw or backpack, and each tap too short for a tick to see it held, is in
   * exactly one read.
   */
  read(): Commands;
  /** Presses paw or backpack for the next read, for a button on the screen. */
  press(command: "paw" | "backpack"): void;
  /**
   * Turns the joystick on or off. While it is on, a finger that lands on the left
   * half of the canvas steers with it.
   */
  setTouchPad(on: boolean): void;
  /** Where to draw the joystick, in CSS pixels, while a finger steers with it. */
  pad(): PadPicture | undefined;
  /** Stops listening to the page. */
  dispose(): void;
}

/**
 * Listens to the keyboard, the fingers and the mouse, asks for the gamepads, and
 * merges them all into the commands of each tick.
 */
export function createInput({
  canvas,
  page,
  getGamepads,
  pick,
  touchPad = false,
  worldHasInput = () => true,
}: InputOptions): Input {
  const keyboard = new KeyboardState();
  const gamepads = new GamepadReader();
  const pointers = new PointerControls();
  pointers.setPad(touchPad);
  const pressed = { paw: false, backpack: false };
  const listening = new AbortController();

  function listen<K extends keyof GlobalEventHandlersEventMap>(
    target: EventTarget,
    type: K,
    listener: (event: GlobalEventHandlersEventMap[K]) => void,
  ) {
    target.addEventListener(type, listener as EventListener, {
      signal: listening.signal,
    });
  }

  function pointerDown(event: PointerEvent) {
    const isMouse = event.pointerType === "mouse";
    if (isMouse && event.button !== LEFT_BUTTON) {
      return;
    }
    pointers.down(
      event.pointerId,
      isMouse ? "mouse" : "touch",
      new Vec(event.clientX, event.clientY),
      new Vec(canvas.clientWidth, canvas.clientHeight),
    );
    // The canvas keeps getting this pointer's events when it slides off it.
    canvas.setPointerCapture(event.pointerId);
  }

  function pointerMove(event: PointerEvent) {
    if (event.pointerType === "mouse" && event.button === LEFT_BUTTON) {
      // While another mouse button is held, the browser reports the left one
      // going down or up as a move.
      if (event.buttons & LEFT_BUTTON_BIT) {
        pointerDown(event);
      } else {
        pointerUp(event);
      }
      return;
    }
    pointers.move(event.pointerId, new Vec(event.clientX, event.clientY));
  }

  function pointerUp(event: PointerEvent) {
    pointers.up(event.pointerId);
  }

  listen(canvas, "pointerdown", pointerDown);
  listen(canvas, "pointermove", pointerMove);
  listen(canvas, "pointerup", pointerUp);
  listen(canvas, "pointercancel", pointerUp);

  listen(page, "keydown", (event) => {
    // With one of these held it is a shortcut of the browser, such as Ctrl+S.
    // macOS also never reports the key-up of a key pressed together with Cmd.
    if (event.ctrlKey || event.altKey || event.metaKey) {
      return;
    }
    // Not even remembered: the Enter that closes a screen is no paw press.
    if (!worldHasInput()) {
      return;
    }
    if (isGameKey(event.code)) {
      // Tab and Space would move the focus and the page.
      event.preventDefault();
      keyboard.down(event.code, event.repeat);
    }
  });
  listen(page, "keyup", (event) => keyboard.up(event.code));

  // The page never sees a key or a finger go up while it lacks the focus.
  listen(page, "blur", () => {
    keyboard.clear();
    pointers.clear();
  });

  return {
    read() {
      const keys = keyboard.read();
      const gamepad = gamepads.read(getGamepads().map(snapshot));
      const { move: joystick, point } = pointers.read();
      const commands: Commands = {
        move: mergeMove(keys.move, gamepad.move, joystick),
        pointer: point && pick(point.x, point.y),
        paw: keys.paw || gamepad.paw || pressed.paw,
        backpack: keys.backpack || gamepad.backpack || pressed.backpack,
      };
      pressed.paw = false;
      pressed.backpack = false;
      return commands;
    },
    press(command) {
      pressed[command] = true;
    },
    setTouchPad: (on) => pointers.setPad(on),
    pad: () => pointers.pad(),
    dispose: () => listening.abort(),
  };
}

/** Copies a gamepad, because some browsers keep changing the same object. */
function snapshot(gamepad: GamepadState | null) {
  return (
    gamepad && {
      mapping: gamepad.mapping,
      buttons: gamepad.buttons.map((button) => button.pressed),
      axes: gamepad.axes,
    }
  );
}
