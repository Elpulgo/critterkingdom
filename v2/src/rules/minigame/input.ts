/** What the player does in a mini-game during one tick. */
export interface MiniGameInput {
  /**
   * The direction held sideways: below 0 for left, above 0 for right, and 0 for
   * neither. How far it is from 0 makes no difference.
   */
  readonly moveX: number;
  /** Whether paw was pressed since the tick before. */
  readonly paw: boolean;
  /** Whether the menu was asked for since the tick before. */
  readonly menu: boolean;
  /**
   * The snack or flower tapped since the tick before, counted from 0 at the
   * left, if any. A tap beside them is no pick.
   */
  readonly pick?: number;
}

/** Plays the sound effects of the mini-games. */
export interface Sounds {
  /** Plays the sound effect with the name once. */
  playSound(name: string): void;
}
