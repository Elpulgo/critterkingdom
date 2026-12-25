import type { BossReward } from "../rules/combat/bosses";
import type { EnemyDef, Preset } from "../rules/combat/enemies";
import { BIG_PETAL, Health, petalMaximum } from "../rules/combat/health";
import { Regrowth } from "../rules/combat/regrowth";
import { weaponInUse } from "../rules/combat/weapons";
import type { Session } from "../rules/session/session";
import { GameClock } from "../rules/tick";
import type { HudState } from "../ui/hud";
import type { ActorsFight } from "./actors";

/** The id of the snack that a boss is fed with. */
const BOSS_SNACK = "berry";

export interface SessionFightOptions {
  /** Every enemy of the game, from enemies.json. */
  readonly definitions: readonly EnemyDef[];
  /** What each boss gives, by boss id, from bosses.json; the others give nothing. */
  readonly bossRewards: ReadonlyMap<string, BossReward>;
  /**
   * The age preset that the game is played on. Every map takes it when the critter
   * enters it.
   */
  readonly preset: Preset;
  /**
   * Whether Peaceful mode is on; off if left out. Every map takes it when the
   * critter enters it. Tell the map that the critter is on about a change.
   */
  readonly peaceful?: boolean;
  /** Whether the fight stands still now, as behind an open screen. */
  readonly paused: () => boolean;
}

/** What the fights on all maps of one game share. */
export interface SessionFight {
  /**
   * What createActors needs on every map: the same petals, game time and bosses
   * that are friends.
   */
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
 * The fight of a session: a defeat and a cleared room count for its quests, the
 * critter swings the weapon in use, and has 3 petals and one more for each Big
 * Petal held, up to 5. It starts with all of them.
 *
 * Feeding a boss takes a berry if the player holds one, and works without one
 * too. It unlocks the boss's sticker, and gives its rewards when that is new. The
 * boss then stays a friend on every map until the game is closed: it is not saved,
 * so after that it fights again, but gives nothing more.
 */
export function sessionFight(
  session: Session,
  options: SessionFightOptions,
): SessionFight {
  const { definitions, bossRewards, paused } = options;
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
      get peaceful() {
        return options.peaceful;
      },
      health,
      regrowth: new Regrowth(health),
      clock,
      weapon: () =>
        weaponInUse(session.weapons(), session.inventory().chosenWeapon()),
      onDefeat: (enemyId) => session.defeatEnemy(enemyId),
      onRoomCleared: (roomId) => session.clearRoom(roomId),
      friends: new Set(),
      onBossBefriended(bossId) {
        // First the berry, because befriending is the save point.
        session.spend(BOSS_SNACK);
        const { items = [], weapon = "" } = bossRewards.get(bossId) ?? {};
        session.befriend(bossId, items, weapon);
      },
      paused,
    },
    update: growPetals,
    petals: () => ({ petals: health.petals(), maxPetals: health.max() }),
  };
}
