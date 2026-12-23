import { describe, expect, it } from "vitest";
import { Rect, Vec } from "../geom/geom";
import type { Grid } from "../world/collision";
import { parseMap } from "../world/tilemap";
import type { Facing } from "./facing";
import { Player, WALK_SPEED } from "./player";

/** One tick at 60 ticks per second. The critter walks 0.075 in one tick. */
const TICK = 1 / 60;

const NO_INPUT = new Vec(0, 0);
const UP = new Vec(0, -1);
const DOWN = new Vec(0, 1);
const LEFT = new Vec(-1, 0);
const RIGHT = new Vec(1, 0);

/** How many ticks a swing of 0.25 seconds lasts. */
const SWING_TICKS = 15;

/** Open ground without walls. */
const FIELD = new Rect(new Vec(0, 0), new Vec(6.25, 6.25));

/** The ground of the map that solidMiddle gives the walls of. */
const MAP_AREA = new Rect(new Vec(0, 0), new Vec(3, 3));

/** The walls of a map of 3 by 3 cells where only the middle cell is solid. */
function solidMiddle(): Grid {
  return parseMap({
    orientation: "orthogonal",
    infinite: false,
    width: 3,
    height: 3,
    tilewidth: 128,
    tileheight: 128,
    tilesets: [{ firstgid: 1, name: "solid", tilecount: 1 }],
    layers: [
      {
        name: "collision",
        type: "tilelayer",
        width: 3,
        height: 3,
        data: [0, 0, 0, 0, 1, 0, 0, 0, 0],
      },
    ],
  }).collision;
}

function playerAt(x: number, y: number, walls?: Grid): Player {
  const player = new Player(new Vec(x, y));
  player.walls = walls;
  return player;
}

/** Updates the player for some ticks without any direction input. */
function wait(player: Player, ticks: number, area = FIELD): void {
  for (let i = 0; i < ticks; i++) {
    player.update(TICK, NO_INPUT, area);
  }
}

/** Expects a point up to the rounding of summed steps. */
function expectNear(got: Vec, want: Vec, message?: string): void {
  expect(got.x, message).toBeCloseTo(want.x, 9);
  expect(got.y, message).toBeCloseTo(want.y, 9);
}

describe("a walking player", () => {
  it("walks four and a half tiles a second to its target and stops exactly on it", () => {
    const player = playerAt(0.625, 3.125);
    player.walkTo(new Vec(1.25, 3.125));

    wait(player, 8);
    expect(WALK_SPEED).toBe(4.5);
    expectNear(player.pos, new Vec(1.225, 3.125));
    expect(player.target()).toEqual(new Vec(1.25, 3.125));

    wait(player, 1);
    expect(player.pos).toEqual(new Vec(1.25, 3.125));
    expect(player.target()).toBeUndefined();
  });

  it("stops at the edge of the walkable area", () => {
    const player = playerAt(6.21875, 3.125);

    player.update(TICK, RIGHT, FIELD);

    expect(player.pos).toEqual(new Vec(6.25, 3.125));
  });

  it("walks to the nearest point inside when its target is outside the walkable area", () => {
    const player = playerAt(5.9375, 3.125);
    player.walkTo(new Vec(9.375, 3.125));

    wait(player, 10);

    expect(player.pos).toEqual(new Vec(6.25, 3.125));
    expect(player.target()).toBeUndefined();
  });

  it("follows a route through each point in order and stops on the last", () => {
    const a = new Vec(0.75, 3.125);
    const b = new Vec(0.75, 2.9375);
    const c = new Vec(0.8875, 2.9375);
    const player = playerAt(0.625, 3.125);
    player.walkAlong([a, b, c]);

    // A tick that would overshoot a point stops on it, and the next tick heads
    // for the following point.
    const onTheWay = [
      new Vec(0.7, 3.125),
      a,
      new Vec(0.75, 3.05),
      new Vec(0.75, 2.975),
      b,
      new Vec(0.825, 2.9375),
    ];
    for (const [i, want] of onTheWay.entries()) {
      wait(player, 1);
      expectNear(player.pos, want, `tick ${i + 1}`);
      expect(player.target(), `tick ${i + 1}`).toEqual(c);
    }

    wait(player, 1);
    expect(player.pos).toEqual(c);
    expect(player.target()).toBeUndefined();
    expect(player.moved()).toBe(true);

    wait(player, 1);
    expect(player.pos).toEqual(c);
    expect(player.moved()).toBe(false);
  });

  it.each<{ name: string; interrupt: (player: Player) => void; want: Vec }>([
    {
      name: "a direction input walks that way",
      interrupt: (player) => player.update(TICK, UP, FIELD),
      want: new Vec(0.775, 3.05),
    },
    {
      name: "an empty route stops the walk",
      interrupt: (player) => player.walkAlong([]),
      want: new Vec(0.775, 3.125),
    },
    {
      name: "placing the critter stops the walk",
      interrupt: (player) => player.place(new Vec(2.5, 1.25)),
      want: new Vec(2.5, 1.25),
    },
  ])(
    "drops every remaining point of an interrupted route: $name",
    ({ interrupt, want }) => {
      const player = playerAt(0.625, 3.125);
      player.walkAlong([
        new Vec(1.25, 3.125),
        new Vec(1.25, 5),
        new Vec(3.75, 5),
      ]);
      wait(player, 2);

      interrupt(player);
      wait(player, 60);

      expectNear(player.pos, want);
      expect(player.target()).toBeUndefined();
    },
  );
});

describe("a player among walls", () => {
  it("cannot walk into a solid cell", () => {
    const player = playerAt(0.5625, 1.5, solidMiddle());
    // The feet box is 0.75 wide and 0.625 high, 0.0625 left of the solid cell.
    expect(player.box()).toEqual(
      new Rect(new Vec(0.1875, 0.875), new Vec(0.9375, 1.5)),
    );

    player.update(TICK, RIGHT, MAP_AREA);
    expectNear(player.pos, new Vec(0.625, 1.5));
    expectNear(player.box().min, new Vec(0.25, 0.875));
    expectNear(player.box().max, new Vec(1, 1.5));

    player.update(TICK, RIGHT, MAP_AREA);
    expectNear(player.pos, new Vec(0.625, 1.5));
    expect(player.moved()).toBe(false);
  });

  it("slides along a wall when it is pushed against it diagonally", () => {
    const player = playerAt(0.59375, 1.5, solidMiddle());

    // The step is (0.06, 0.045), and the wall is 0.03125 away.
    player.update(TICK, new Vec(0.8, 0.6), MAP_AREA);

    expectNear(player.pos, new Vec(0.625, 1.545));
    expect(player.moved()).toBe(true);
  });

  it("gives up a walk target behind a wall once it no longer gets closer", () => {
    const player = playerAt(0.5625, 1.5, solidMiddle());
    player.walkTo(new Vec(2.5, 1.5));

    // The first tick still moves 0.0625 of its 0.075, up to the wall.
    wait(player, 1, MAP_AREA);
    expect(player.target()).toEqual(new Vec(2.5, 1.5));

    wait(player, 1, MAP_AREA);
    expect(player.target()).toBeUndefined();
    expectNear(player.pos, new Vec(0.625, 1.5));
  });

  it("drops a whole route when a wall blocks the way to one of its points", () => {
    const player = playerAt(0.5625, 1.5, solidMiddle());
    // The first point lies behind the solid cell, the second on open ground
    // that the critter could reach.
    player.walkAlong([new Vec(2.5, 1.5), new Vec(0.5625, 2.75)]);

    wait(player, 30, MAP_AREA);

    expect(player.target()).toBeUndefined();
    expectNear(player.pos, new Vec(0.625, 1.5));
  });
});

describe("a player that an enemy can hurt", () => {
  it("is hit only in the middle 60% of its body, which stands on its feet", () => {
    const player = playerAt(3.125, 3.125);

    expectNear(player.hurtBox().min, new Vec(2.825, 2.325));
    expectNear(player.hurtBox().max, new Vec(3.425, 2.925));
  });
});

describe("a player swinging the stick", () => {
  it("swings for exactly a quarter of a second and cannot start again before that", () => {
    const player = playerAt(3.125, 3.125);
    expect(player.swing(RIGHT)).toBe(true);

    for (let i = 1; i < SWING_TICKS; i++) {
      wait(player, 1);
      expect(player.swinging(), `tick ${i}`).toBe(true);
    }
    expect(player.swing(UP)).toBe(false);
    expect(player.facing).toBe("right");
    expect(player.swingDir()).toEqual(RIGHT);

    wait(player, 1);
    expect(player.swinging()).toBe(false);
    expect(player.swing(UP)).toBe(true);
  });

  it.each([
    { name: "without input", input: NO_INPUT },
    { name: "with a direction held", input: LEFT },
  ])(
    "stands still during a swing and walks on along its route afterwards: $name",
    ({ input }) => {
      const player = playerAt(0.625, 3.125);
      player.walkTo(new Vec(5.625, 3.125));
      player.swing(RIGHT);

      for (let i = 1; i <= SWING_TICKS; i++) {
        player.update(TICK, input, FIELD);
        expect(player.pos, `tick ${i}`).toEqual(new Vec(0.625, 3.125));
        expect(player.moved(), `tick ${i}`).toBe(false);
      }
      expect(player.target()).toEqual(new Vec(5.625, 3.125));

      wait(player, 1);
      expectNear(player.pos, new Vec(0.7, 3.125));
      expect(player.moved()).toBe(true);
    },
  );

  it.each<{
    name: string;
    facing: Facing;
    dir: Vec;
    wantFacing: Facing;
    wantDir: Vec;
    wantBox: Rect;
  }>([
    {
      name: "down",
      facing: "up",
      dir: DOWN,
      wantFacing: "down",
      wantDir: DOWN,
      wantBox: new Rect(new Vec(2.4375, 2.375), new Vec(3.8125, 3.75)),
    },
    {
      name: "up",
      facing: "down",
      dir: UP,
      wantFacing: "up",
      wantDir: UP,
      wantBox: new Rect(new Vec(2.4375, 1.5), new Vec(3.8125, 2.875)),
    },
    {
      name: "left",
      facing: "down",
      dir: LEFT,
      wantFacing: "left",
      wantDir: LEFT,
      wantBox: new Rect(new Vec(2, 1.9375), new Vec(3.375, 3.3125)),
    },
    {
      name: "right",
      facing: "down",
      dir: RIGHT,
      wantFacing: "right",
      wantDir: RIGHT,
      wantBox: new Rect(new Vec(2.875, 1.9375), new Vec(4.25, 3.3125)),
    },
    {
      name: "aimed up and to the right faces the larger, upward part",
      facing: "right",
      dir: new Vec(3, -4),
      wantFacing: "up",
      wantDir: new Vec(0.6, -0.8),
      wantBox: new Rect(new Vec(2.7, 1.5875), new Vec(4.075, 2.9625)),
    },
    {
      name: "no direction swings along the current facing",
      facing: "left",
      dir: NO_INPUT,
      wantFacing: "left",
      wantDir: LEFT,
      wantBox: new Rect(new Vec(2, 1.9375), new Vec(3.375, 3.3125)),
    },
  ])(
    "faces the way it swings, from half a unit above its feet, and reaches wider than the stick: $name",
    ({ facing, dir, wantFacing, wantDir, wantBox }) => {
      const player = playerAt(3.125, 3.125);
      player.facing = facing;

      player.swing(dir);

      expect(player.facing).toBe(wantFacing);
      expectNear(player.swingDir(), wantDir);
      expect(player.swingOrigin()).toEqual(new Vec(3.125, 2.625));
      expectNear(player.swingBox().min, wantBox.min);
      expectNear(player.swingBox().max, wantBox.max);
    },
  );
});
