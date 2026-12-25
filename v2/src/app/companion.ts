import type { Species } from "../rules/critter/species";
import type { Facing } from "../rules/entity/facing";
import { Follower } from "../rules/entity/follower";
import type { Vec } from "../rules/geom/geom";
import type { Session } from "../rules/session/session";
import { onGround, type WorldPoint } from "../rules/world/space";
import type { GameMap } from "../rules/world/tilemap";

/** How the companion is drawn in a frame. */
export interface CompanionState {
  /** Another one each time that a critter starts to follow the player. */
  readonly id: number;
  readonly speciesId: string;
  /** Where its feet are, on top of the ground there. */
  readonly position: WorldPoint;
  readonly facing: Facing;
  /** Whether it moved in the last tick. */
  readonly walking: boolean;
}

/** Where the companion is on the floor plan, as the rules see it. */
export interface CompanionSpot {
  /** Another one each time that a critter starts to follow the player. */
  readonly id: number;
  /** Where its feet are, in world units. */
  readonly pos: Vec;
}

/** The befriended critter that follows the player on one map, if there is one. */
export interface Companion {
  /**
   * Runs one tick, after the player's own, with the player's feet at playerPos.
   * The session's companion walks a step behind on the player's trail. One that
   * was chosen since the last tick starts at the player's feet, and one that was
   * sent home is gone.
   */
  update(playerPos: Vec): void;
  /**
   * Puts the companion at the player's feet at once, as after a nap, which takes
   * the player to another spot of the map. Without a companion it does nothing.
   */
  place(playerPos: Vec): void;
  /** Where the companion is now; undefined when nobody follows the player. */
  spot(): CompanionSpot | undefined;
  /**
   * How to draw the companion, alpha of the way between the last two ticks;
   * undefined when nobody follows the player.
   */
  state(alpha: number): CompanionState | undefined;
}

export interface CompanionOptions {
  /** The map that the player walks on. */
  readonly map: GameMap;
  /** Every species of critter in the game. */
  readonly species: readonly Species[];
}

/** The critter that follows, with where it was a tick ago. */
interface Following {
  readonly id: number;
  readonly speciesId: string;
  readonly follower: Follower;
  before: Vec;
}

/**
 * Makes the companion for one stay on a map. The one that the session has now
 * stands at the player's feet from the start. As in v1, a companion that is not
 * among the species, as an old save may have, is logged and stays home; the
 * session keeps it.
 */
export function createCompanion(
  session: Pick<Session, "companion">,
  playerPos: Vec,
  { map, species }: CompanionOptions,
): Companion {
  /** The session's companion when it was last looked at. */
  let chosen: string | undefined;
  let following: Following | undefined;
  let lastId = 0;

  /** Has the critter with this species id, or nobody, start to follow. */
  function choose(speciesId: string | undefined, pos: Vec) {
    chosen = speciesId;
    following = undefined;
    if (speciesId === undefined) {
      return;
    }
    if (!species.some(({ id }) => id === speciesId)) {
      console.warn(
        `companion "${speciesId}" stays home: not a critter species`,
      );
      return;
    }
    lastId++;
    const follower = new Follower(pos);
    following = { id: lastId, speciesId, follower, before: pos };
  }

  choose(session.companion(), playerPos);

  return {
    update(playerPos) {
      const wanted = session.companion();
      if (wanted !== chosen) {
        choose(wanted, playerPos);
      } else if (following) {
        following.before = following.follower.pos;
        following.follower.update(playerPos);
      }
    },
    place(playerPos) {
      if (following) {
        following.follower.place(playerPos);
        following.before = playerPos;
      }
    },
    spot: () => following && { id: following.id, pos: following.follower.pos },
    state(alpha) {
      if (!following) {
        return undefined;
      }
      const { id, speciesId, follower, before } = following;
      const step = follower.pos.sub(before);
      return {
        id,
        speciesId,
        position: onGround(map, before.add(step.scale(alpha))),
        facing: follower.facing,
        walking: !step.isZero(),
      };
    },
  };
}
