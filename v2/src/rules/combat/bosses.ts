import { Fields, listOf } from "../content/fields";

/** What a boss hands over the first time it is befriended. */
export interface BossReward {
  /** The ids of the items it gives, one of each, in order. */
  readonly items: readonly string[];
  /** The id of the weapon it gives; empty for none. */
  readonly weapon: string;
}

/**
 * Reads the rewards by boss id from parsed bosses.json: a list of
 * {"id", "rewards": {"items": [...], "weapon": ""}}. Throws on an entry with an
 * empty or duplicate id, an empty reward item or a field of the wrong JSON
 * type. A boss without an entry gives no rewards.
 */
export function parseBossRewards(json: unknown): Map<string, BossReward> {
  const rewards = new Map<string, BossReward>();
  listOf(json, "bosses").forEach((element, index) => {
    const id = new Fields(element, `boss ${index}`).text("id");
    if (!id) {
      throw new Error(`boss ${index}: empty id`);
    }
    const owner = `boss ${index} "${id}"`;
    if (rewards.has(id)) {
      throw new Error(`${owner}: duplicate id`);
    }
    const reward = new Fields(element, owner).object("rewards");
    const items = reward.texts("items");
    const empty = items.indexOf("");
    if (empty >= 0) {
      throw new Error(`${owner}: reward item ${empty} is empty`);
    }
    rewards.set(id, { items, weapon: reward.text("weapon") });
  });
  return rewards;
}
