import type { Preset } from "../combat/enemies";

/** What an age preset turns on. */
export interface Profile {
  /** The preset that the enemies play on, for `forPreset`. */
  readonly enemies: Preset;
  /** Whether an arrow points to the next quest step. */
  readonly helperArrow: boolean;
  /** How many hints to give. */
  readonly hints: "fewer" | "more";
  /**
   * Whether the critter walks where a finger taps, without the joystick. When
   * false the preset leaves the controls as they are.
   */
  readonly tapToWalk: boolean;
}

const EXPLORER: Profile = {
  enemies: "explorer",
  helperArrow: false,
  hints: "fewer",
  tapToWalk: false,
};

const LITTLE_EXPLORER: Profile = {
  enemies: "little-explorer",
  helperArrow: true,
  hints: "more",
  tapToWalk: true,
};

/**
 * The profile of an age preset. It takes any text, because a save can hold a
 * preset this game does not know; every value other than "little-explorer"
 * gives Explorer's profile.
 */
export function profileFor(preset: string): Profile {
  return preset === "little-explorer" ? LITTLE_EXPLORER : EXPLORER;
}
