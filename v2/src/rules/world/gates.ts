import type { Rect } from "../geom/geom";
import { cellRange, cellsRect, type Grid } from "./collision";
import type { Gate } from "./rooms";

/** What the playthrough answers about the things that open gates. */
export interface GateKeys {
  /** Whether the companion lights the dark or the critter holds a lantern. */
  readonly lightsTheDark: boolean;
  /** Whether the quest is done. */
  questDone(quest: string): boolean;
}

/** Whether a gate is open: a light gate for a light, a quest gate after its quest. */
export function gateOpens(
  { needs, quest }: Pick<Gate, "needs" | "quest">,
  { lightsTheDark, questDone }: GateKeys,
): boolean {
  return needs === "light" ? lightsTheDark : questDone(quest);
}

/** The gates of one map, which block their cells while they are closed. */
export interface Gates {
  /**
   * Opens every gate that isOpen allows and closes every other one; all of them
   * without isOpen. A gate with feetBox in one of its cells does not close: it
   * waits, open, for an update after the box has left, so that it never shuts
   * the critter in a wall. Without feetBox, no gate waits. Returns whether any
   * gate opened or closed.
   */
  update(
    isOpen: ((gate: Gate) => boolean) | undefined,
    feetBox?: Rect,
  ): boolean;
  /** Whether the gate with this object id is closed. */
  closed(objectId: number): boolean;
}

/**
 * The gates on the walls of their map. They all start open and block nothing
 * until the first update.
 */
export function createGates(gates: readonly Gate[], walls: Grid): Gates {
  const closed = new Set<number>();

  return {
    update(isOpen, feetBox) {
      let changed = false;
      for (const gate of gates) {
        const { objectId, rect } = gate;
        const open = isOpen?.(gate) ?? false;
        if (open && closed.has(objectId)) {
          closed.delete(objectId);
          walls.setBlocked(rect, false);
          changed = true;
        } else if (
          !open &&
          !closed.has(objectId) &&
          !feetBox?.overlaps(blockedArea(rect))
        ) {
          closed.add(objectId);
          walls.setBlocked(rect, true);
          changed = true;
        }
      }
      return changed;
    },
    closed: (objectId) => closed.has(objectId),
  };
}

/** The area of the cells that blocking rect blocks. */
function blockedArea(rect: Rect): Rect {
  const { minCol, minRow, maxCol, maxRow } = cellRange(rect);
  return cellsRect({ col: minCol, row: minRow }, { col: maxCol, row: maxRow });
}
