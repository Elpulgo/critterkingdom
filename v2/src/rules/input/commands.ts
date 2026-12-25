import { type Rect, Vec } from "../geom/geom";

/** Something on the map that a tap can pick, so that the critter walks to it. */
export interface TapTarget {
  readonly id: string;
  readonly kind:
    "villager" | "critter" | "item" | "pot" | "enemy" | "wall_slot";
  /**
   * Where its feet touch the ground, in world units, or for something in a wall
   * the point to walk up to. It is read again on every tick, so a critter on its
   * way to a target that moves follows it when this is the target's position of
   * the moment.
   */
  readonly pos: Vec;
  /**
   * The part of the floor plan that a tap must be on to pick it, for something
   * that lies flat. Without it, a tap picks what stands upright at pos.
   */
  readonly area?: Rect;
  /**
   * How high above the ground plane the area lies, in world units, for one on top
   * of a wall. A tap on the front of that wall picks it too. 0 when left out.
   */
  readonly areaHeight?: number;
  /**
   * Whether it is an enemy that has been defeated, so that the critter leaves it
   * alone. It is read again on every tick too.
   */
  readonly defeated?: boolean;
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

/**
 * What the world gets of the commands of one tick: nothing while a screen is
 * open, so that the critter does not walk or swing behind it.
 */
export function worldCommands(
  commands: Commands,
  screenOpen: boolean,
): Commands {
  return screenOpen
    ? { move: new Vec(0, 0), paw: false, backpack: false }
    : commands;
}
