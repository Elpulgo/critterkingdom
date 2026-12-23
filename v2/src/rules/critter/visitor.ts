import type { Species } from "./species";

const DAY_MS = 24 * 60 * 60 * 1000;

/** A date on the player's own calendar. */
export interface CalendarDate {
  readonly year: number;
  /** 1 for January to 12 for December, unlike Date's getMonth. */
  readonly month: number;
  readonly day: number;
}

/**
 * The species id of the daily visitor on the date: one of the species flagged
 * dailyVisitor, or undefined when none is. They take turns in id order, one
 * per day, so the visitor changes every day when there are at least two.
 */
export function dailyVisitor(
  species: readonly Species[],
  date: CalendarDate,
): string | undefined {
  const ids = species
    .filter((candidate) => candidate.dailyVisitor)
    .map(({ id }) => id)
    .sort();
  // Days before 1970 are negative, and at() counts those from the end. Without
  // ids the index is NaN, and at() finds nothing in the empty list.
  return ids.at(dayNumber(date) % ids.length);
}

/** The number of days from 1970-01-01 to the date, negative before then. */
function dayNumber({ year, month, day }: CalendarDate): number {
  return Date.UTC(year, month - 1, day) / DAY_MS;
}
