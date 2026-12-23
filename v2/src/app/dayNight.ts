import type { TimeOfDay } from "../rules/critter/species";

/** The time of day of the whole game. */
export interface DayNight {
  now(): TimeOfDay;
  /** Turns day into night, and night into day. */
  sleep(): void;
}

/**
 * Starts as day, as every game does: the time of day is not saved. Make one per
 * game, so that it stays the same from map to map.
 */
export function createDayNight(): DayNight {
  let time: TimeOfDay = "day";
  return {
    now: () => time,
    sleep() {
      time = time === "day" ? "night" : "day";
    },
  };
}
