import { type CharacterKind, ROSTER } from "../render/models/roster";
import type { CharacterState } from "../render/sprites/characterSprite";
import type { ActionName } from "../rules/anim/animator";
import type { Face } from "../rules/anim/face";
import { SHARED_COATS } from "../rules/avatar/coats";

/** Every kind of character, in the order their rows stand on the page. */
const KINDS = Object.keys(ROSTER) as CharacterKind[];

/** What a developer can change by editing the characters test page's URL. */
export interface CharactersTestSettings {
  /** The kinds of characters to show, each in a row of its own. */
  readonly kinds: readonly CharacterKind[];
  /** The coat of the playable critters; their first one if undefined. */
  readonly coatId?: string;
  /** The id of the hat on everybody with a head. */
  readonly hat?: string;
  /** The name of the emote above everybody. */
  readonly emote?: string;
}

/**
 * Reads the settings from the query part of a URL: `?kind=boss` shows only that
 * kind, and anything else shows all of them. `?coat=grey` gives the playable
 * critters a coat that all of them can have, and anything else their first one.
 * `?hat=leaf_crown` and `?emote=heart` are taken as they are, so that a name that
 * does not exist gives an error on the page.
 */
export function readCharactersTestSettings(
  search: string,
): CharactersTestSettings {
  const params = new URLSearchParams(search);
  const kind = KINDS.find((name) => name === params.get("kind"));
  const coat = SHARED_COATS.find(({ id }) => id === params.get("coat"));
  return {
    kinds: kind ? [kind] : KINDS,
    coatId: coat?.id,
    // An empty name is no name, just like a missing one.
    hat: params.get("hat") || undefined,
    emote: params.get("emote") || undefined,
  };
}

/** What everybody does at a moment. */
export interface Moment extends Pick<
  CharacterState,
  "facing" | "walking" | "action" | "face"
> {
  readonly animation: "idle" | "walk" | ActionName;
}

interface Step {
  readonly animation: Moment["animation"];
  readonly face: Face;
  readonly seconds: number;
}

/** What everybody plays, one after the other, before turning to a new side. */
const STEPS: readonly Step[] = [
  // Long enough for the blink, which ends each 4 seconds of idle.
  { animation: "idle", face: "default", seconds: 4 },
  { animation: "idle", face: "happy", seconds: 2 },
  { animation: "idle", face: "closed", seconds: 2 },
  { animation: "walk", face: "default", seconds: 2 },
  { animation: "swing", face: "default", seconds: 2 },
  { animation: "hurt", face: "default", seconds: 2 },
  { animation: "nap", face: "default", seconds: 2 },
];

const SECONDS_PER_SIDE = STEPS.reduce((sum, { seconds }) => sum + seconds, 0);

const SIDES = ["down", "right", "up", "left"] as const;

/** An action starts again this often, because a swing is over in a moment. */
const ACTION_SECONDS = 1;

/** What everybody does this many seconds after the start. */
export function momentAt(seconds: number): Moment {
  const turns = Math.floor(seconds / SECONDS_PER_SIDE);
  let into = seconds % SECONDS_PER_SIDE;
  let index = 0;
  while (into >= STEPS[index].seconds) {
    into -= STEPS[index].seconds;
    index++;
  }
  const { animation, face } = STEPS[index];
  return {
    animation,
    face,
    facing: SIDES[turns % SIDES.length],
    walking: animation === "walk",
    action:
      animation === "idle" || animation === "walk"
        ? undefined
        : { name: animation, seconds: into % ACTION_SECONDS },
  };
}
