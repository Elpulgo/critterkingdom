/** The playable species, by id as stored in a save, in the title's order. */
export const SPECIES = [
  "fox",
  "bunny",
  "hedgehog",
  "horse",
  "pony",
  "doll_star",
  "doll_dancer",
  "doll_explorer",
  "emberpup",
  "puddlefin",
  "leafling",
  "zapbug",
] as const;

const FIRST_PRESET_NAME = "Pip";

/**
 * The names a child can tap instead of typing one. They read the same in
 * Swedish and English.
 */
export const PRESET_NAMES: readonly string[] = [
  FIRST_PRESET_NAME,
  "Nova",
  "Sol",
  "Mio",
  "Tuva",
  "Luna",
  "Kotte",
  "Bus",
];

/** The longest name a critter can have, in code points. */
export const MAX_NAME_LENGTH = 12;

/**
 * Turns a typed name into the critter's name: trimmed, and cut to
 * MAX_NAME_LENGTH. An empty or all-space name gives the first preset name.
 */
export function cleanName(typed: string): string {
  const letters = Array.from(typed.trim());
  // The cut can end on a space, so it is trimmed again.
  const name = letters.slice(0, MAX_NAME_LENGTH).join("").trim();
  return name || FIRST_PRESET_NAME;
}
