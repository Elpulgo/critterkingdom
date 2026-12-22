import { SaveError } from "./save";
import type { Critter } from "./save";
import { readSave } from "./store";
import type { Store } from "./store";

/** The number of save slots, numbered from 1. */
export const SLOT_COUNT = 3;

/** What one save slot holds. */
export type Slot =
  /** Nothing is saved in the slot; a new game may use it. */
  | { readonly number: number; readonly state: "empty" }
  /** The slot holds a save that reads back. */
  | {
      readonly number: number;
      readonly state: "filled";
      readonly critter: Critter;
    }
  /**
   * Something may be saved in the slot but it cannot be read: it is corrupt,
   * from a newer game, or the store failed. It must not be overwritten.
   */
  | {
      readonly number: number;
      readonly state: "unreadable";
      readonly error: unknown;
    };

/**
 * Returns the store key of a slot, "slot1" to "slot3". Throws a SaveError
 * with code "invalid-slot" for any other slot.
 */
export function slotKey(slot: number): string {
  if (!Number.isInteger(slot) || slot < 1 || slot > SLOT_COUNT) {
    throw new SaveError("invalid-slot", `slot ${slot} not in 1..${SLOT_COUNT}`);
  }
  return `slot${slot}`;
}

/**
 * Reads every save slot, in slot order. A slot is only empty when the store
 * is sure nothing is saved there. Never writes to the store.
 */
export function readSlots(store: Store): readonly Slot[] {
  return Array.from({ length: SLOT_COUNT }, (_, i) => readSlot(store, i + 1));
}

function readSlot(store: Store, number: number): Slot {
  try {
    const { critter } = readSave(store, slotKey(number));
    return { number, state: "filled", critter };
  } catch (error) {
    if (error instanceof SaveError && error.code === "not-found") {
      return { number, state: "empty" };
    }
    return { number, state: "unreadable", error };
  }
}
