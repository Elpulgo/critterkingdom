import { Vec } from "../geom/geom";
import { snapDirection } from "./direction";

/** How far a finger slides on the joystick for full tilt, in CSS pixels. */
export const PAD_RADIUS = 64;

/** What the fingers and the mouse ask for during one tick, in screen pixels. */
export interface PointerInput {
  /** The way the joystick steers: zero, or one of eight directions of length 1. */
  readonly move: Vec;
  /** Where a finger or the mouse is held on the world. */
  readonly point?: Vec;
  /** Where to draw the joystick; set only while a finger steers with it. */
  readonly pad?: { readonly centre: Vec; readonly knob: Vec };
}

/**
 * What a held pointer does. It is decided where the pointer goes down and kept
 * until it lifts, so sliding across the screen never surprises.
 */
type Role =
  /** The critter walks towards this finger. */
  | "walk"
  /** The critter walks towards the mouse. */
  | "mouse"
  /** Steers with the joystick. */
  | "pad"
  /** Does nothing. */
  | "idle";

interface HeldPointer {
  role: Role;
  /** Where it went down. */
  readonly start: Vec;
  /** Where it is now. */
  pos: Vec;
}

/**
 * Turns fingers and the mouse into input. A pointer held on the world points
 * where to walk. While the joystick is on, a finger that lands on the left half
 * of the screen steers instead, from the spot where it landed.
 */
export class PointerControls {
  /** The pointers on the screen by id, the newest last. */
  private readonly held = new Map<number, HeldPointer>();
  private padOn = false;

  /**
   * A finger landed, or the left mouse button went down, at pos on a screen of
   * the given width and height.
   */
  down(id: number, kind: "touch" | "mouse", pos: Vec, screen: Vec): void {
    const role = kind === "mouse" ? "mouse" : this.fingerRole(pos, screen);
    // An id that is still held, because its lift was never seen, starts anew.
    this.held.delete(id);
    this.held.set(id, { role, start: pos, pos });
  }

  /** A pointer moved. One that is not held, like a hovering mouse, is ignored. */
  move(id: number, pos: Vec): void {
    const pointer = this.held.get(id);
    if (pointer) {
      pointer.pos = pos;
    }
  }

  /** A finger lifted, or the mouse button was let go. */
  up(id: number): void {
    this.held.delete(id);
  }

  /**
   * Forgets every held pointer. One that is still down does nothing until it
   * lifts and goes down again. The joystick stays on or off.
   */
  clear(): void {
    this.held.clear();
  }

  /**
   * Turns the joystick on or off. A finger already on the screen keeps its role,
   * except that one steering when the joystick goes off does nothing until it
   * lifts.
   */
  setPad(on: boolean): void {
    this.padOn = on;
    const steering = this.newest("pad");
    if (!on && steering) {
      steering.role = "idle";
    }
  }

  /** What the pointers ask for now. The newest finger wins over the mouse. */
  read(): PointerInput {
    const point = (this.newest("walk") ?? this.newest("mouse"))?.pos;
    const steering = this.newest("pad");
    if (!steering) {
      return { move: new Vec(0, 0), point };
    }
    const { start, pos } = steering;
    const slide = pos.sub(start);
    return {
      move: snapDirection(slide.scale(1 / PAD_RADIUS)),
      point,
      pad: { centre: start, knob: start.add(slide.clampLen(PAD_RADIUS)) },
    };
  }

  private fingerRole(pos: Vec, screen: Vec): Role {
    if (!this.padOn || pos.x >= screen.x / 2) {
      return "walk";
    }
    return this.newest("pad") ? "idle" : "pad";
  }

  private newest(role: Role): HeldPointer | undefined {
    return [...this.held.values()].findLast((p) => p.role === role);
  }
}
