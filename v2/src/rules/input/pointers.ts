import { Vec } from "../geom/geom";
import { snapDirection } from "./direction";

/** How far a finger slides on the joystick for full tilt, in CSS pixels. */
export const PAD_RADIUS = 64;

/** What the fingers and the mouse ask for during one tick, in screen pixels. */
export interface PointerInput {
  /** The way the joystick steers: zero, or one of eight directions of length 1. */
  readonly move: Vec;
  /**
   * Where a finger or the mouse is held on the world, or was tapped since the
   * tick before.
   */
  readonly point?: Vec;
}

/** Where to draw the joystick, in screen pixels. */
export interface PadPicture {
  readonly centre: Vec;
  readonly knob: Vec;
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
  /** Where it is now, or where it lifted. */
  pos: Vec;
  /** Whether a tick has seen it. */
  seen: boolean;
  /** Whether it lifted before a tick saw it; it then stays for one read. */
  lifted: boolean;
}

/**
 * Turns fingers and the mouse into input. A pointer held on the world points
 * where to walk. While the joystick is on, a finger that lands on the left half
 * of the screen steers instead, from the spot where it landed.
 */
export class PointerControls {
  /** The pointers on the screen, and unseen taps, by id, the newest last. */
  private readonly held = new Map<number, HeldPointer>();
  private padOn = false;

  /**
   * A finger landed, or the left mouse button went down, at pos on a screen of
   * the given width and height.
   */
  down(id: number, kind: "touch" | "mouse", pos: Vec, screen: Vec): void {
    const role = kind === "mouse" ? "mouse" : this.fingerRole(pos, screen);
    this.held.set(id, { role, start: pos, pos, seen: false, lifted: false });
  }

  /** A pointer moved. One that is not held, like a hovering mouse, is ignored. */
  move(id: number, pos: Vec): void {
    const pointer = this.held.get(id);
    if (pointer && !pointer.lifted) {
      pointer.pos = pos;
    }
  }

  /**
   * A finger lifted, or the mouse button was let go. A tap on the world that no
   * tick has seen yet still counts.
   */
  up(id: number): void {
    const pointer = this.held.get(id);
    if (!pointer) {
      return;
    }
    const points = pointer.role === "walk" || pointer.role === "mouse";
    if (points && !pointer.seen) {
      pointer.lifted = true;
    } else {
      this.held.delete(id);
    }
  }

  /**
   * Forgets every held pointer and every tap that no tick has seen yet. A pointer
   * that is still down does nothing until it lifts and goes down again. The
   * joystick stays on or off.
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

  /**
   * What the pointers ask for during one tick. Call it once per tick: a tap that
   * began and ended since the last read is in this one only. The newest finger
   * wins over the mouse.
   */
  read(): PointerInput {
    const point = (this.newest("walk") ?? this.newest("mouse"))?.pos;
    const steering = this.newest("pad");
    const move = steering
      ? snapDirection(steering.pos.sub(steering.start).scale(1 / PAD_RADIUS))
      : new Vec(0, 0);
    for (const [id, pointer] of this.held) {
      pointer.seen = true;
      if (pointer.lifted) {
        this.held.delete(id);
      }
    }
    return { move, point };
  }

  /**
   * Where to draw the joystick; undefined unless a finger steers with it. Unlike
   * read, it changes nothing, so every frame may ask.
   */
  pad(): PadPicture | undefined {
    const steering = this.newest("pad");
    if (!steering) {
      return undefined;
    }
    const { start, pos } = steering;
    const slide = pos.sub(start);
    return { centre: start, knob: start.add(slide.clampLen(PAD_RADIUS)) };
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
