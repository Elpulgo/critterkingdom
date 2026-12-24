import type { EnemyDef, Preset } from "../rules/combat/enemies";
import { BIG_PETAL, Health, petalMaximum } from "../rules/combat/health";
import { Regrowth } from "../rules/combat/regrowth";
import { weaponInUse } from "../rules/combat/weapons";
import type { Session } from "../rules/session/session";
import { GameClock } from "../rules/tick";
import type { HudState } from "../ui/hud";
import type { ActorsFight } from "./actors";

export interface SessionFightOptions {
  /** Every enemy of the game, from enemies.json. */
  readonly definitions: readonly EnemyDef[];
  /**
   * The age preset that the game is played on. Every map takes it when the critter
   * enters it.
   */
  readonly preset: Preset;
  /** Whether the fight stands still now, as behind an open screen. */
  readonly paused: () => boolean;
}

/** What the fights on all maps of one game share. */
export interface SessionFight {
  /** What createActors needs on every map: the same petals and game time. */
  readonly needs: ActorsFight;
  /**
   * Makes room for a new, empty petal for each Big Petal that the player got.
   * Call it on every tick, after everything that can give one.
   */
  update(): void;
  /** The petals to show now. */
  petals(): HudState;
}

/**
 * The fight of a session: a defeat counts for its quests, the critter swings the
 * weapon in use, and has 3 petals and one more for each Big Petal held, up to 5.
 * It starts with all of them.
 */
export function sessionFight(
  session: Session,
  options: SessionFightOptions,
): SessionFight {
  const { definitions, paused } = options;
  const clock = new GameClock();
  const health = new Health(clock.now);

  function growPetals() {
    const maximum = petalMaximum(session.itemCount(BIG_PETAL));
    while (health.max() < maximum) {
      health.growMax();
    }
  }
  growPetals();
  health.heal(health.max());

  return {
    needs: {
      definitions,
      get preset() {
        return options.preset;
      },
      health,
      regrowth: new Regrowth(health),
      clock,
      weapon: () =>
        weaponInUse(session.weapons(), session.inventory().chosenWeapon()),
      onDefeat: (enemyId) => session.defeatEnemy(enemyId),
      paused,
    },
    update: growPetals,
    petals: () => ({ petals: health.petals(), maxPetals: health.max() }),
  };
}
