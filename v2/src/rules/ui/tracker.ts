import { Rect, Vec } from "../geom/geom";
import type { Entry } from "../quest/log";
import { PART_GAP } from "./hudLayout";

/** One active quest as the quest tracker shows it. */
export interface TrackerRow {
  /** The quest's id. */
  readonly quest: string;
  /** The icon name of the current step, such as "berry". */
  readonly icon: string;
  /** "2/5" on a step that needs more than one, otherwise empty. */
  readonly counter: string;
}

/**
 * One row per active quest: main quests first, then the others, each in the
 * order of entries.
 */
export function trackerRows(entries: readonly Entry[]): TrackerRow[] {
  return entries
    .filter(({ status }) => status === "active")
    .sort((a, b) => Number(b.quest.main) - Number(a.quest.main))
    .map(({ quest, step, count, need }) => ({
      quest: quest.id,
      icon: quest.steps[step].icon,
      counter: need > 1 ? `${count}/${need}` : "",
    }));
}

/** Whether the tracker looks the same with either rows. */
export function sameTrackerRows(
  a: readonly TrackerRow[],
  b: readonly TrackerRow[],
): boolean {
  return (
    a.length === b.length &&
    a.every(
      ({ quest, icon, counter }, i) =>
        quest === b[i].quest && icon === b[i].icon && counter === b[i].counter,
    )
  );
}

/**
 * Where count rows go, the first one at the top: it fills the tracker's slot,
 * and the others are as big and follow below it.
 */
export function trackerRowBoxes(slot: Rect, count: number): Rect[] {
  const step = slot.max.y - slot.min.y + PART_GAP;
  return Array.from({ length: count }, (_, i) => {
    const down = new Vec(0, i * step);
    return new Rect(slot.min.add(down), slot.max.add(down));
  });
}
