import { describe, expect, it } from "vitest";
import { feetBox } from "../entity/body";
import { Rect, Vec } from "../geom/geom";
import { Grid } from "./collision";
import { createGates, gateOpens } from "./gates";
import type { Gate } from "./rooms";

/** A gate over the area from (x0, y0) to (x1, y1). */
function gate(
  objectId: number,
  [x0, y0, x1, y1]: [number, number, number, number],
  quest = "",
): Gate {
  return {
    objectId,
    rect: new Rect(new Vec(x0, y0), new Vec(x1, y1)),
    needs: quest ? "quest" : "light",
    quest,
  };
}

/** The solid cells of a grid, one text per row, where # is solid. */
function drawn(grid: Grid): string[] {
  return Array.from({ length: grid.rows }, (_, row) =>
    Array.from({ length: grid.cols }, (_, col) =>
      grid.solid(col, row) ? "#" : ".",
    ).join(""),
  );
}

describe("what opens a gate", () => {
  const cave = gate(1, [0, 0, 1, 1]);
  const bridge = gate(2, [0, 0, 1, 1], "fix_the_bridge");

  it.each([
    { rule: "a light gate opens for a light", light: true, open: true },
    {
      rule: "a light gate stays shut in the dark, whatever quest is done",
      light: false,
      open: false,
    },
  ])("$rule", ({ light, open }) => {
    expect(
      gateOpens(cave, { lightsTheDark: light, questDone: () => true }),
    ).toBe(open);
  });

  it.each([
    {
      rule: "a quest gate opens once its quest is done",
      done: "fix_the_bridge",
      open: true,
    },
    {
      rule: "a quest gate stays shut for a light and another quest",
      done: "find_the_hat",
      open: false,
    },
  ])("$rule", ({ done, open }) => {
    expect(
      gateOpens(bridge, {
        lightsTheDark: true,
        questDone: (quest) => quest === done,
      }),
    ).toBe(open);
  });
});

describe("the gates of a map in play", () => {
  const farAway = feetBox(new Vec(0.5, 3));

  it("a closed gate blocks its cells and an opened one frees them again", () => {
    const walls = new Grid(5, 3);
    // The upper cell of gate 2 is a wall of the map too.
    walls.setSolid(3, 0, true);
    const gates = createGates(
      [gate(1, [1, 0, 2, 2]), gate(2, [3, 0, 4, 2])],
      walls,
    );
    const update = (...open: number[]) => {
      gates.update(({ objectId }) => open.includes(objectId), farAway);
      return {
        walls: drawn(walls),
        closed: [1, 2].filter((id) => gates.closed(id)),
      };
    };

    expect(update(1)).toEqual({
      walls: ["...#.", "...#.", "....."],
      closed: [2],
    });
    expect(update(2)).toEqual({
      walls: [".#.#.", ".#...", "....."],
      closed: [1],
    });
    expect(update(1, 2)).toEqual({
      walls: ["...#.", ".....", "....."],
      closed: [],
    });
  });

  it("every gate is closed when nobody says what is open", () => {
    const walls = new Grid(4, 3);
    const gates = createGates(
      [gate(1, [1, 0, 2, 1]), gate(2, [3, 1, 4, 2])],
      walls,
    );

    gates.update(undefined, farAway);

    expect(drawn(walls)).toEqual([".#..", "...#", "...."]);
    expect([gates.closed(1), gates.closed(2)]).toEqual([true, true]);
  });

  it.each<{ where: string; area: [number, number, number, number] }>([
    { where: "the gate", area: [2, 0, 3, 1] },
    // A gate blocks whole cells, so its cell counts and not only its area.
    { where: "a cell the gate covers in part", area: [2.9, 0, 3, 1] },
  ])(
    "a gate never closes on the critter standing in $where, and closes once it has left",
    ({ area }) => {
      const walls = new Grid(4, 1);
      const gates = createGates([gate(1, area)], walls);
      const shut = () => false;

      gates.update(shut, feetBox(new Vec(2.25, 1)));
      expect(drawn(walls)).toEqual(["...."]);
      expect(gates.closed(1)).toBe(false);

      // The feet box, 0.375 to either side, now only touches the gate's cell.
      gates.update(shut, feetBox(new Vec(1.625, 1)));
      expect(drawn(walls)).toEqual(["..#."]);
      expect(gates.closed(1)).toBe(true);
    },
  );
});
