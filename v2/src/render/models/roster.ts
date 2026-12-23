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
import {
  BAKER_BADGER,
  BEAVER_WOODCUTTER,
  GRANDMA_HEDGEHOG,
  MAYOR_OWL,
  PIP_MOUSE,
} from "./villagers";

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
  villager: [
    MAYOR_OWL,
    BAKER_BADGER,
    BEAVER_WOODCUTTER,
    GRANDMA_HEDGEHOG,
    PIP_MOUSE,
  ],
} satisfies Record<string, readonly CharacterDescription[]>;
