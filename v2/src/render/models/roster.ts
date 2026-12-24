import type { Critter } from "../../rules/save/save";
import {
  BRISTLECONE,
  CRANKY_CRAB,
  GRUMBLING_GRUB,
  QUEEN_GRUMBLEBEE,
} from "./bosses";
import type { CharacterDescription, CoatChoice } from "./characterModel";
import {
  BUZZY_BEE,
  GRUMPY_MUSHROOM,
  ROLLING_PINECONE,
  SULKY_SLIME,
  THISTLE_BEAST,
} from "./enemies";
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
import {
  BAT,
  BIRD,
  BUTTERFLY,
  CATERPILLAR,
  DRAGONFLY,
  FAWN,
  FIREFLY,
  FROG,
  LADYBUG,
  MOLE,
  RACCOON,
  SEAL,
  SNAIL,
  SQUIRREL,
  TURTLE,
} from "./wildCritters";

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
  wild: [
    FIREFLY,
    FROG,
    SNAIL,
    BIRD,
    SQUIRREL,
    BUTTERFLY,
    LADYBUG,
    DRAGONFLY,
    CATERPILLAR,
    FAWN,
    RACCOON,
    TURTLE,
    SEAL,
    BAT,
    MOLE,
  ],
  enemy: [
    SULKY_SLIME,
    THISTLE_BEAST,
    GRUMPY_MUSHROOM,
    ROLLING_PINECONE,
    BUZZY_BEE,
  ],
  boss: [GRUMBLING_GRUB, BRISTLECONE, CRANKY_CRAB, QUEEN_GRUMBLEBEE],
} satisfies Record<string, readonly CharacterDescription[]>;

export type CharacterKind = keyof typeof ROSTER;

/** The description of a character. Throws when the roster has none by that id. */
export function describeCharacter(
  kind: CharacterKind,
  id: string,
): CharacterDescription {
  const description = ROSTER[kind].find((character) => character.id === id);
  if (description === undefined) {
    throw new Error(`the roster has no ${kind} character "${id}"`);
  }
  return description;
}

/** How the player's critter looks. */
export interface PlayerLooks {
  readonly description: CharacterDescription;
  readonly coat: CoatChoice;
}

/**
 * How to draw the critter of a save. One of a species without a model, such as
 * from a newer game, is the fox in its first coat, and so is the empty critter of
 * a new game.
 */
export function describePlayer({
  species,
  colour,
}: Pick<Critter, "species" | "colour">): PlayerLooks {
  const description = ROSTER.playable.find(({ id }) => id === species);
  return description
    ? { description, coat: { species, coatId: colour } }
    : { description: FOX, coat: { species: FOX.id, coatId: "" } };
}
