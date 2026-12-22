import type { Commands } from "./commands";
import { keyDirection } from "./direction";

/** The keys of each command, as KeyboardEvent.code. */
const UP = ["ArrowUp", "KeyW"];
const DOWN = ["ArrowDown", "KeyS"];
const LEFT = ["ArrowLeft", "KeyA"];
const RIGHT = ["ArrowRight", "KeyD"];
const PAW = ["Space", "Enter", "KeyE"];
const BACKPACK = ["Escape", "Tab"];
const GAME_KEYS = new Set([
  ...UP,
  ...DOWN,
  ...LEFT,
  ...RIGHT,
  ...PAW,
  ...BACKPACK,
]);

/** Whether the game does something with a key, by its KeyboardEvent.code. */
export function isGameKey(code: string): boolean {
  return GAME_KEYS.has(code);
}

/**
 * The keys that are held, and what was pressed since the last read. Keys are
 * named by KeyboardEvent.code, their place on the keyboard, so that WASD is the
 * same block of keys on every layout.
 */
export class KeyboardState {
  private readonly held = new Set<string>();
  private paw = false;
  private backpack = false;

  /**
   * A key went down. An auto-repeat of a held key (KeyboardEvent.repeat) changes
   * nothing.
   */
  down(code: string, repeat: boolean): void {
    if (repeat || this.held.has(code)) {
      return;
    }
    this.held.add(code);
    this.paw ||= PAW.includes(code);
    this.backpack ||= BACKPACK.includes(code);
  }

  /** A key was let go. A press that nobody has read yet still counts. */
  up(code: string): void {
    this.held.delete(code);
  }

  /** Forgets every held key and every press that nobody has read yet. */
  clear(): void {
    this.held.clear();
    this.paw = false;
    this.backpack = false;
  }

  /**
   * What the keyboard asks for during one tick. Call it once per tick: each
   * press of paw or backpack is in exactly one read.
   */
  read(): Omit<Commands, "pointer"> {
    const { paw, backpack } = this;
    this.paw = false;
    this.backpack = false;
    const move = keyDirection(
      this.holdsAny(UP),
      this.holdsAny(DOWN),
      this.holdsAny(LEFT),
      this.holdsAny(RIGHT),
    );
    return { move, paw, backpack };
  }

  private holdsAny(codes: readonly string[]): boolean {
    return codes.some((code) => this.held.has(code));
  }
}
