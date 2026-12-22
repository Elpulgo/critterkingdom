import type { Vec } from "../geom/geom";

/** Something on the map that a tap can pick, so that the critter walks to it. */
export interface TapTarget {
  readonly id: string;
  readonly kind: "villager" | "critter" | "item" | "enemy";
  /**
   * Where its feet touch the ground, in world units. It is read again on every
   * tick, so a critter on its way to a target that moves follows it when this is
   * the target's position of the moment.
   */
  readonly pos: Vec;
}

/**
 * What the player asks for during one tick, merged from every device, so that
 * the rules never know whether a child uses a tablet, a keyboard or a gamepad.
 */
export interface Commands {
  /** The way to walk: zero, or one of eight directions of length 1. */
  readonly move: Vec;
  /**
   * Set while a finger or the left mouse button is held on the world, and for one
   * tick after a tap that ended before a tick could see it held: the point of the
   * floor plan under it, and the target it is on, if any.
   */
  readonly pointer?: { readonly point: Vec; readonly target?: TapTarget };
  /** Whether paw was pressed since the tick before. */
  readonly paw: boolean;
  /** Whether the backpack was asked for since the tick before. */
  readonly backpack: boolean;
}

/**
 * The way to walk when several devices give a direction in the same tick: the
 * keyboard wins over the gamepad, which wins over the joystick on the screen.
 */
export function mergeMove(keys: Vec, gamepad: Vec, joystick: Vec): Vec {
  if (!keys.isZero()) {
    return keys;
  }
  return gamepad.isZero() ? joystick : gamepad;
}
