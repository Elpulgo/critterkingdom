import type { Lang } from "../i18n/i18n";
import type { Catalog } from "../inventory/catalog";
import type { Quest } from "../quest/definition";

/**
 * How long, in seconds, a new celebration ignores presses, so that a child who
 * is still tapping through the villager's lines gets to see it.
 */
const LOCK_SECONDS = 0.6;

/** What the player does to the celebration during one tick. */
export interface CelebrationInput {
  /** Whether paw was pressed. */
  readonly paw: boolean;
  /** Whether the player tapped the screen. */
  readonly tap: boolean;
}

/**
 * The rules of the screen that shows when a quest is finished: its texts, the
 * happy villager who gave the quest and a picture of each part of the reward.
 * Drawing it is up to the caller. Paw or a tap closes it, once it has been up
 * for 0.6 seconds of ticks.
 */
export class Celebration {
  /** The words over it all, "Well done!" in English. */
  readonly heading: string;
  /** The quest's title; its id when it has none in the player's language. */
  readonly title: string;
  /** The id of the villager who gave the quest, such as "mayor_owl". */
  readonly giver: string;
  /** The giver's name. */
  readonly name: string;
  /** The expression of the giver's portrait. */
  readonly face = "happy";
  /** The reward item's icon, then "sticker", each only when there is one. */
  readonly rewardIcons: readonly string[];
  private elapsedSeconds = 0;
  private closed = false;

  /**
   * Celebrates the finished quest. items gives the icon of the reward item, lang
   * is the player's language, and t looks up a text in it by its string-table
   * key.
   */
  constructor(
    quest: Quest,
    items: Catalog,
    lang: Lang,
    t: (key: string) => string,
  ) {
    this.heading = t("ui.quest.done");
    this.title = quest.title[lang] || quest.id;
    this.giver = quest.giver;
    this.name = t(`npc.${quest.giver}.name`);
    // The player does not get an item that the catalog does not know either.
    const item = items.item(quest.reward.item);
    this.rewardIcons = [
      ...(item ? [item.icon] : []),
      ...(quest.reward.sticker ? ["sticker"] : []),
    ];
  }

  /** Whether the player has closed it. */
  done(): boolean {
    return this.closed;
  }

  /**
   * Runs one tick with the player's input in it. The time it has been up is that
   * of the ticks before this one.
   */
  update(dtSeconds: number, { paw, tap }: CelebrationInput): void {
    if (this.elapsedSeconds >= LOCK_SECONDS && (paw || tap)) {
      this.closed = true;
    }
    this.elapsedSeconds += dtSeconds;
  }
}
