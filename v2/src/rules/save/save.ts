import { Fields, kindOf } from "../content/fields";
import { migrations } from "./migrate";
import type { RawSave } from "./migrate";

/**
 * The version of the save format that encode writes. Versions 1 and 2 are
 * v1's; version 3 has the position in tiles.
 */
export const CURRENT_VERSION = 3;

/** The player critter's chosen identity. */
export interface Critter {
  readonly name: string;
  readonly species: string;
  readonly colour: string;
}

/** Where a playthrough stands. */
export interface Progress {
  /** The map the critter is on, such as "village". */
  readonly map: string;
  /** The critter's feet position on the map, in tiles. */
  readonly x: number;
  readonly y: number;
  /**
   * The quests, inventory and picked map items, as the JSON object they are
   * stored as. The save format does not look inside it.
   */
  readonly session?: Readonly<Record<string, unknown>>;
}

/** The saved state of a playthrough. */
export interface SaveGame {
  readonly version: number;
  readonly critter: Critter;
  /** Absent in a save with no playthrough yet. */
  readonly progress?: Progress;
  /**
   * The age preset picked for this slot, "explorer" or "little-explorer";
   * empty when none has been picked yet.
   */
  readonly preset: string;
}

/** What is wrong with a save, or with where it should be. */
export type SaveErrorCode =
  "corrupt" | "newer-version" | "not-found" | "invalid-key" | "invalid-slot";

/** Says why a save could not be read or written; callers go by the code. */
export class SaveError extends Error {
  override readonly name = "SaveError";
  readonly code: SaveErrorCode;

  /** The cause is the error behind the failure, when there is one. */
  constructor(code: SaveErrorCode, message: string, cause?: unknown) {
    super(message, { cause });
    this.code = code;
  }
}

/**
 * Writes a save as JSON, always at CURRENT_VERSION. Throws when the position
 * is not finite, because JSON would turn it into null.
 */
export function encode(save: Omit<SaveGame, "version">): string {
  const { critter, progress, preset } = save;
  if (progress) {
    checkPosition(progress);
  }
  return JSON.stringify({
    version: CURRENT_VERSION,
    critter,
    progress,
    preset: preset || undefined,
  });
}

/**
 * Reads a save, migrating an older version up to CURRENT_VERSION. Throws a
 * SaveError: "newer-version" when the save's version is above
 * CURRENT_VERSION, "corrupt" when it is not a valid save.
 */
export function decode(text: string): SaveGame {
  try {
    return read(migrate(JSON.parse(text)));
  } catch (error) {
    throw asSaveError(error, "corrupt save");
  }
}

/**
 * Gives a SaveError as it is, and any other error met while reading stored
 * text as one with code "corrupt", its message starting with the prefix.
 */
export function asSaveError(error: unknown, prefix: string): SaveError {
  if (error instanceof SaveError) {
    return error;
  }
  const reason = error instanceof Error ? error.message : String(error);
  return new SaveError("corrupt", `${prefix}: ${reason}`, error);
}

function migrate(json: unknown): RawSave {
  const start = new Fields(json, "save").wholeNumber("version");
  if (start > CURRENT_VERSION) {
    throw new SaveError(
      "newer-version",
      `save has version ${start}, newer than ${CURRENT_VERSION}`,
    );
  }

  let raw = json as RawSave;
  for (let version = start; version < CURRENT_VERSION; version++) {
    const step = migrations.get(version);
    if (!step) {
      // Also a save without a version, which reads as 0.
      throw new Error(`save: no migration from version ${version}`);
    }
    raw = step(raw);
  }
  return raw;
}

/** Reads a save that is in the shape of CURRENT_VERSION. */
function read(raw: RawSave): SaveGame {
  const fields = new Fields(raw, "save");
  const critter = fields.object("critter");
  return {
    version: CURRENT_VERSION,
    critter: {
      name: critter.text("name"),
      species: critter.text("species"),
      colour: critter.text("colour"),
    },
    ...(fields.has("progress") && { progress: readProgress(raw.progress) }),
    preset: fields.text("preset"),
  };
}

function readProgress(json: unknown): Progress {
  const fields = new Fields(json, "save progress");
  const position = { x: fields.number("x"), y: fields.number("y") };
  checkPosition(position);
  const { session } = json as { session?: unknown };
  return {
    map: fields.text("map"),
    ...position,
    ...(session !== undefined && { session: sessionOf(session) }),
  };
}

function sessionOf(json: unknown): Readonly<Record<string, unknown>> {
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    throw new Error(`save session: want an object, got ${kindOf(json)}`);
  }
  return json as Record<string, unknown>;
}

function checkPosition({ x, y }: { x: number; y: number }): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error(`save progress: position ${x}, ${y} is not finite`);
  }
}
