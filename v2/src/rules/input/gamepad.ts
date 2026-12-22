import { Vec } from "../geom/geom";
import type { Commands } from "./commands";
import { keyDirection, snapDirection } from "./direction";

/** The buttons and axes the game uses, by their place in the standard mapping. */
const A = 0;
const Y = 3;
const START = 9;
const PAD_UP = 12;
const PAD_DOWN = 13;
const PAD_LEFT = 14;
const PAD_RIGHT = 15;
const STICK_X = 0;
const STICK_Y = 1;

/** The state of one gamepad at one moment, as plain data from the Gamepad API. */
export interface GamepadSnapshot {
  /** "standard" when the browser knows which button is which. */
  readonly mapping: string;
  /** Whether each button is held. */
  readonly buttons: readonly boolean[];
  /** The sticks, each axis from -1 to 1. */
  readonly axes: readonly number[];
}

/**
 * Turns gamepad snapshots into commands. A gamepad without the standard mapping
 * is ignored, because its buttons could be anywhere.
 */
export class GamepadReader {
  private before: readonly (GamepadSnapshot | null)[] = [];

  /**
   * What the gamepads ask for during one tick. Call it once per tick with a new
   * snapshot of every gamepad, each at the same place in the list every time and
   * null where there is none: a button counts as pressed in the read in which it
   * went down. The first gamepad that gives a direction decides the way to walk.
   */
  read(pads: readonly (GamepadSnapshot | null)[]): Omit<Commands, "pointer"> {
    let move = new Vec(0, 0);
    let paw = false;
    let backpack = false;
    pads.forEach((pad, i) => {
      if (pad?.mapping !== "standard") {
        return;
      }
      const before = this.before[i];
      const wentDown = (button: number) =>
        pad.buttons[button] && !before?.buttons[button];
      if (move.isZero()) {
        move = padDirection(pad);
      }
      paw ||= wentDown(A);
      backpack ||= wentDown(START) || wentDown(Y);
    });
    this.before = pads;
    return { move, paw, backpack };
  }
}

/** The way one gamepad points: its d-pad, or else its left stick. */
function padDirection({ buttons, axes }: GamepadSnapshot): Vec {
  const dPad = keyDirection(
    buttons[PAD_UP],
    buttons[PAD_DOWN],
    buttons[PAD_LEFT],
    buttons[PAD_RIGHT],
  );
  return dPad.isZero()
    ? snapDirection(new Vec(axes[STICK_X], axes[STICK_Y]))
    : dPad;
}
