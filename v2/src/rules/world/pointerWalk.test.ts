import { describe, expect, it } from "vitest";
import { INTERACT_REACH } from "../entity/interact";
import { Player } from "../entity/player";
import { Vec } from "../geom/geom";
import type { Commands, TapTarget } from "../input/commands";
import { Grid } from "./collision";
import { PointerWalk, type PointerWalkOptions } from "./pointerWalk";
import { walkableArea } from "./walls";

/** One tick at 60 ticks per second. The critter walks 0.075 in one tick. */
const TICK = 1 / 60;

/** The ground of a map of 6 by 4 cells. */
const AREA = walkableArea({ cols: 6, rows: 4 });

/** A map without walls. */
const MEADOW = new Grid(6, 4);

/**
 * A garden where a wall fills column 3 from the top down to row 2, so that the
 * only way past it is the gap below it, cell (3,3).
 */
const GARDEN = new Grid(6, 4);
for (const row of [0, 1, 2]) {
  GARDEN.setSolid(3, row, true);
}

/** Feet that centre the feet box in cell (1,1), west of the garden's wall. */
const WEST = new Vec(1.5, 1.8125);
/** A spot east of the garden's wall, in cell (5,1). */
const BEHIND_WALL = new Vec(5, 1.5);

const NOTHING: Commands = {
  move: new Vec(0, 0),
  paw: false,
  backpack: false,
};
const walk = (x: number, y: number): Commands => ({
  ...NOTHING,
  move: new Vec(x, y),
});
const hold = (point: Vec, target?: TapTarget): Commands => ({
  ...NOTHING,
  pointer: { point, target },
});

/** A critter on a map, steered by a PointerWalk. */
function critterAt(pos: Vec, grid: Grid, options?: PointerWalkOptions) {
  const player = new Player(pos);
  player.walls = grid;
  const pointerWalk = new PointerWalk(options);
  return {
    player,
    /** Gives the same commands for some ticks; returns the targets reached. */
    run(commands: Commands, ticks: number): TapTarget[] {
      const reached: TapTarget[] = [];
      for (let i = 0; i < ticks; i++) {
        const target = pointerWalk.steer(player, commands, grid, AREA);
        if (target) {
          reached.push(target);
        }
        player.update(TICK, commands.move, AREA);
      }
      return reached;
    },
  };
}

/** Expects the critter to stand still on a spot. */
function expectStoppedAt(player: Player, spot: Vec): void {
  expect(player.pos.x).toBeCloseTo(spot.x, 9);
  expect(player.pos.y).toBeCloseTo(spot.y, 9);
  expect(player.moved()).toBe(false);
  expect(player.target()).toBeUndefined();
}

// The longest walk below is about 7 units, under 2 seconds of walking.
const LONG_ENOUGH = 240;

describe("a pointer held on the ground", () => {
  it("walks the critter round a wall to the spot behind it", () => {
    const { player, run } = critterAt(WEST, GARDEN);

    run(hold(BEHIND_WALL), LONG_ENOUGH);

    expectStoppedAt(player, BEHIND_WALL);
  });

  it("walks to the nearest reachable cell when it is on a solid one", () => {
    // Cells (2,1) and (4,1) are equally near to the wall cell (3,1). The lower
    // column wins, so the critter goes round to the west side.
    const { player, run } = critterAt(new Vec(5.5, 1.8125), GARDEN);

    run(hold(new Vec(3.5, 1.5)), LONG_ENOUGH);

    expectStoppedAt(player, new Vec(2.5, 1.8125));
  });

  it("leads the critter back when it moves to another cell", () => {
    // After 20 ticks the critter is on its way to the gap. The spot is under 2.5
    // units back from there, and the way on round the wall is far longer than
    // the 4.5 units of one second.
    const { player, run } = critterAt(WEST, GARDEN);
    const back = new Vec(1.5, 0.875);

    run(hold(BEHIND_WALL), 20);
    run(hold(back), 60);

    expectStoppedAt(player, back);
  });

  it.each([
    ["on the spot it moved to", BEHIND_WALL, new Vec(5.5, 1.75), undefined],
    // The feet box reaches 0.375 to each side and the map ends at x = 6.
    [
      "at the edge of the map that it moved to",
      BEHIND_WALL,
      new Vec(5.9, 1.75),
      new Vec(5.625, 1.75),
    ],
    // The feet box is 0.625 high and the wall ends at y = 3.
    [
      "against a wall that it moved close to",
      new Vec(3.5, 3.75),
      new Vec(3.25, 3.25),
      new Vec(3.25, 3.625),
    ],
    [
      "beside a solid cell that it moved within",
      new Vec(3.5, 1.5),
      new Vec(3.75, 1.25),
      new Vec(2.5, 1.8125),
    ],
  ])("ends the walk %s inside one cell", (_, first, moved, want = moved) => {
    const { player, run } = critterAt(WEST, GARDEN);

    run(hold(first), 10);
    run(hold(moved), 1);
    expect(player.target()).toEqual(want);

    run(hold(moved), LONG_ENOUGH);
    expectStoppedAt(player, want);
  });
});

describe("a pointer held since before the critter arrived", () => {
  const SPOT = new Vec(5, 1.5);

  it.each([
    { on: "the ground", target: undefined },
    {
      on: "a villager",
      target: { id: "baker", kind: "villager", pos: SPOT } as const,
    },
  ])(
    "does not walk it to $on until it is let go and pressed again",
    ({ target }) => {
      const { player, run } = critterAt(WEST, MEADOW, { awaitRelease: true });

      expect(run(hold(SPOT, target), LONG_ENOUGH)).toEqual([]);
      expectStoppedAt(player, WEST);

      run(NOTHING, 1);
      expectStoppedAt(player, WEST);

      run(hold(SPOT, target), 1);
      expect(player.target()).toEqual(SPOT);
    },
  );

  it("does not keep a direction from moving it at once", () => {
    const { player, run } = critterAt(WEST, MEADOW, { awaitRelease: true });

    // Ten ticks at 4.5 a second are 0.75.
    run({ ...hold(SPOT), move: new Vec(1, 0) }, 10);
    run(hold(SPOT), 60);

    expectStoppedAt(player, WEST.add(new Vec(0.75, 0)));
  });
});

describe("a direction", () => {
  it("takes over from the walk to a tapped spot for good", () => {
    const { player, run } = critterAt(WEST, GARDEN);
    run(hold(BEHIND_WALL), 10);
    const { x, y } = player.pos;

    // Ten ticks at 4.5 a second are 0.75.
    run(walk(-1, 0), 10);
    run(NOTHING, 60);

    expectStoppedAt(player, new Vec(x - 0.75, y));
  });

  it("ends the walk also when it is let go before a swing is over", () => {
    const { player, run } = critterAt(WEST, GARDEN);
    run(hold(BEHIND_WALL), 10);
    const stoodAt = player.pos;

    // A swing lasts 15 ticks, in which the critter stands still.
    player.swing(new Vec(0, 0));
    run(walk(-1, 0), 5);
    run(NOTHING, 60);

    expectStoppedAt(player, stoodAt);
  });
});

describe("a tapped villager, critter or item", () => {
  const START = new Vec(1.5, 2.5);
  const FEET = new Vec(5, 2.5);
  /** A tap on its body, above its feet. */
  const BODY = new Vec(5, 1.875);
  const baker: TapTarget = { id: "baker", kind: "villager", pos: FEET };

  it.each(["villager", "critter", "item"] as const)(
    "is walked to and reported once, on arrival: %s",
    (kind) => {
      const { player, run } = critterAt(START, MEADOW);
      const target: TapTarget = { id: "tapped", kind, pos: FEET };

      const reached = run(hold(BODY, target), LONG_ENOUGH);

      expect(reached).toEqual([target]);
      // The first step that ends within reach of 1.5 ends at most 0.075 inside.
      const distance = FEET.sub(player.pos).len();
      expect(distance).toBeLessThanOrEqual(INTERACT_REACH);
      expect(distance).toBeGreaterThan(INTERACT_REACH - 0.075);
      expect(player.facing).toBe("right");
      expect(player.moved()).toBe(false);
    },
  );

  // Every way ends within reach of the baker, so that only a dropped target
  // reports nothing.
  it.each([
    {
      cancel: "a direction",
      // West to x = 0.9 and then east to x = 3.9.
      then: [
        { commands: walk(-1, 0), ticks: 10 },
        { commands: walk(1, 0), ticks: 40 },
      ],
    },
    {
      cancel: "a press elsewhere",
      then: [{ commands: hold(new Vec(3.75, 3.25)), ticks: 60 }],
    },
  ])("is not reported after $cancel", ({ then }) => {
    const { player, run } = critterAt(START, MEADOW);

    const reached = [
      ...run(hold(BODY, baker), 1),
      ...run(NOTHING, 1),
      ...then.flatMap(({ commands, ticks }) => run(commands, ticks)),
      ...run(NOTHING, 1),
    ];

    expect(reached).toEqual([]);
    expect(FEET.sub(player.pos).len()).toBeLessThan(INTERACT_REACH);
  });

  it("is faced and reported at once when it is already in reach", () => {
    const { player, run } = critterAt(START, MEADOW);
    const near: TapTarget = { ...baker, pos: new Vec(0.5, 2.5) };

    expect(run(hold(near.pos, near), 1)).toEqual([near]);
    expect(player.facing).toBe("left");
    expectStoppedAt(player, START);
  });

  it("is given up when a wall stops the critter on its way", () => {
    // The villager stands behind the garden's wall and walks up to it later.
    const { player, run } = critterAt(WEST, GARDEN);
    const villager = {
      id: "baker",
      kind: "villager" as const,
      pos: new Vec(5.5, 1.8125),
    };

    run(hold(villager.pos, villager), 1);
    run(NOTHING, 60);
    villager.pos = new Vec(4, 1.8125);

    expect(run(NOTHING, 60)).toEqual([]);
    // Flush against the wall, 1.375 from the villager.
    expectStoppedAt(player, new Vec(2.625, 1.8125));
  });

  it("does not make the next walk to a spot run into a wall", () => {
    const { player, run } = critterAt(WEST, GARDEN);
    const villager: TapTarget = {
      id: "baker",
      kind: "villager",
      pos: new Vec(1.5, 3.9375),
    };

    run(hold(BEHIND_WALL), 5);
    run(NOTHING, 1);
    run(hold(villager.pos, villager), 1);
    run(NOTHING, 1);
    // The way round the wall is about 6 units, 80 ticks. By way of the wall it
    // is over 7.5 units, 100 ticks.
    run(hold(BEHIND_WALL), 95);

    expectStoppedAt(player, BEHIND_WALL);
  });
});

describe("a tapped enemy", () => {
  it("is walked to when it is tapped again after a direction ended the walk", () => {
    const { player, run } = critterAt(WEST, MEADOW);
    const enemy: TapTarget = {
      id: "grub",
      kind: "enemy",
      pos: new Vec(5, 1.8125),
    };
    run(hold(enemy.pos, enemy), 5);
    run(walk(-1, 0), 5);

    run(hold(enemy.pos, enemy), 1);
    const reached = run(NOTHING, 60);

    expect(reached[0]).toBe(enemy);
    // Within 1.425, where the swing reaches it, by one step at most.
    expect(player.pos.x).toBeGreaterThan(3.575 - 1e-9);
    expect(player.pos.x).toBeLessThan(3.65);
  });

  it("is given up when a wall stops the critter on its way, also when it comes near later", () => {
    const { player, run } = critterAt(WEST, GARDEN);
    const enemy = {
      id: "grub",
      kind: "enemy" as const,
      pos: new Vec(5.5, 1.8125),
    };

    // The pointer stays down all the time, and the critter does not go round the
    // wall to the ground under it either.
    expect(run(hold(BEHIND_WALL, enemy), LONG_ENOUGH)).toEqual([]);
    // 1.125 from the critter, so that a swing would reach it.
    enemy.pos = new Vec(3.75, 1.8125);

    expect(run(hold(BEHIND_WALL, enemy), 60)).toEqual([]);
    expectStoppedAt(player, new Vec(2.625, 1.8125));
  });
});
