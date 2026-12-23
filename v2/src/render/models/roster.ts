import type { CharacterDescription } from "./characterModel";
import {
  BUNNY,
  DOLL_DANCER,
  DOLL_EXPLORER,
  DOLL_STAR,
  EMBERPUP,
  FOX,
  HEDGEHOG,
  HORSE,
  LEAFLING,
  PONY,
  PUDDLEFIN,
  ZAPBUG,
} from "./playable";

/** The characters that have a model, by kind. */
export const ROSTER = {
  playable: [
    FOX,
    BUNNY,
    HEDGEHOG,
    HORSE,
    PONY,
    DOLL_STAR,
    DOLL_DANCER,
    DOLL_EXPLORER,
    EMBERPUP,
    LEAFLING,
    PUDDLEFIN,
    ZAPBUG,
  ],
} satisfies Record<string, readonly CharacterDescription[]>;
