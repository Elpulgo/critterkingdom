import { Fields, kindOf } from "../content/fields";

/** A save as JSON.parse returned it, at any version. */
export type RawSave = Readonly<Record<string, unknown>>;

/** World pixels per tile in v1, whose saves hold positions in them. */
const V1_PIXELS_PER_TILE = 16;

/**
 * Maps a save version to the step that turns a save of that version into one
 * of the next. decode follows the steps up to the current version, so a new
 * version needs only a new step here. A step throws when the save is broken.
 */
export const migrations: ReadonlyMap<number, (raw: RawSave) => RawSave> =
  new Map([
    [1, nestCritter],
    [2, positionToTiles],
  ]);

/**
 * Version 1 has the critter's name, species and colour at the top level;
 * version 2 has them under "critter". An absent one becomes "".
 */
function nestCritter(raw: RawSave): RawSave {
  const { name = "", species = "", colour = "", ...rest } = raw;
  const critter = { name, species, colour };
  for (const [field, value] of Object.entries(critter)) {
    if (typeof value !== "string") {
      throw new Error(
        `version 1 field "${field}" is ${kindOf(value)}, want a string`,
      );
    }
  }
  return { ...rest, critter };
}

/** Version 2 has the position in v1's world pixels; version 3 in tiles. */
function positionToTiles(raw: RawSave): RawSave {
  const progress = raw.progress ?? undefined;
  if (progress === undefined) {
    return raw;
  }
  const fields = new Fields(progress, "version 2 progress");
  return {
    ...raw,
    progress: {
      ...progress,
      x: fields.number("x") / V1_PIXELS_PER_TILE,
      y: fields.number("y") / V1_PIXELS_PER_TILE,
    },
  };
}
