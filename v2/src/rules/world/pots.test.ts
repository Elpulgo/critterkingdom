import { describe, expect, it } from "vitest";
import { Player } from "../entity/player";
import { Vec } from "../geom/geom";
import { seededRng } from "../random";
import { Grid } from "./collision";
import { createPots, liftPot, ThrownPot } from "./pots";
import { parseMap } from "./tilemap";
import { standingWalls, walkableArea } from "./walls";

describe("what a lifted pot leaves behind", () => {
  const table = [
    { item: "heart", chance: 0.5 },
    { item: "berry", chance: 0.2 },
  ];

  // The first two numbers of each seed are 7: 0.01 0.06, 1: 0.63 0.003 and
  // 2: 0.73 0.33.
  it.each([
    { pot: "a pot that holds a key", holds: "key", seed: 7, left: "key" },
    {
      pot: "a pot without holds, when both rolls hit,",
      holds: "",
      seed: 7,
      left: "heart",
    },
    {
      pot: "a pot without holds, when only the second roll hits,",
      holds: "",
      seed: 1,
      left: "berry",
    },
    {
      pot: "a pot without holds, when no roll hits,",
      holds: "",
      seed: 2,
      left: "",
    },
  ])('$pot leaves "$left"', ({ holds, seed, left }) => {
    expect(liftPot({ holds }, table, seededRng(seed))).toBe(left);
  });
});

describe("the pots of a map", () => {
  /**
   * A map of 5x1 cells with a pot that holds a key on (1,0), one that holds a
   * heart on (3,0) and a push block on (4,0).
   */
  function potRoom() {
    const cell = { y: 0, width: 128, height: 128 };
    const holds = (value: string) => [{ name: "holds", value }];
    const map = parseMap({
      orientation: "orthogonal",
      infinite: false,
      width: 5,
      height: 1,
      tilewidth: 128,
      tileheight: 128,
      layers: [
        {
          name: "objects",
          type: "objectgroup",
          objects: [
            { ...cell, id: 1, type: "pot", x: 128, properties: holds("key") },
            { ...cell, id: 2, type: "pot", x: 384, properties: holds("heart") },
            { ...cell, id: 3, type: "push_block", x: 512 },
          ],
        },
      ],
    });
    const walls = standingWalls(map);
    const pots = createPots(map.puzzles, {
      walls,
      drops: [],
      rng: seededRng(1),
    });
    const standing = () => pots.standing().map(({ objectId }) => objectId);

    /** How far east the critter comes from the first cell. */
    function walkEast(): number {
      const player = new Player(new Vec(0.5, 1));
      player.walls = walls;
      for (let tick = 0; tick < 300; tick++) {
        player.update(1 / 60, new Vec(1, 0), walkableArea(map));
      }
      return player.pos.x;
    }

    return { pots, standing, walkEast };
  }

  it("are each lifted only once, and nothing else is lifted", () => {
    const { pots, standing } = potRoom();

    expect(pots.lift(1)).toBe("key");
    expect(pots.lift(1)).toBeUndefined();
    expect(pots.lift(3)).toBeUndefined();
    expect(standing()).toEqual([2]);
  });

  it("stop the critter while they stand and let it walk over their cell once lifted", () => {
    const { pots, walkEast } = potRoom();
    // Its feet box is 0.375 wide on either side.
    expect(walkEast()).toBeCloseTo(1 - 0.375);

    pots.lift(1);

    expect(walkEast()).toBeCloseTo(3 - 0.375);
  });

  it("stay on their cells while the critter carries one, until it has thrown it", () => {
    const { pots, standing } = potRoom();
    pots.lift(1);

    expect(pots.lift(2)).toBeUndefined();
    expect(standing()).toEqual([2]);

    pots.throwCarried(new Vec(1.5, 1), "right");
    expect(pots.lift(2)).toBe("heart");
  });

  it("all stand again after a nap, also the carried one and the one in the air", () => {
    const { pots, standing } = potRoom();
    pots.lift(1);
    pots.throwCarried(new Vec(1.5, 1), "right");
    pots.lift(2);
    expect(standing()).toEqual([]);

    pots.standAgain();

    expect(standing()).toEqual([1, 2]);
    expect(pots.carried()).toBeUndefined();
    expect(pots.thrown()).toBeUndefined();
  });
});

describe("a thrown pot", () => {
  // It flies 1/6 of a unit a tick, on a map of 10 by 8 cells. The last place is
  // the one on the tick before it breaks.
  it.each([
    {
      name: "after 2.5 units to the right",
      from: [2.5, 3.75],
      facing: "right",
      wall: undefined,
      ticks: 15,
      last: [4.8333, 3.75],
    },
    {
      name: "after 2.5 units to the left",
      from: [6.5, 3.75],
      facing: "left",
      wall: undefined,
      ticks: 15,
      last: [4.1667, 3.75],
    },
    {
      name: "after 2.5 units up",
      from: [4.5, 5.75],
      facing: "up",
      wall: undefined,
      ticks: 15,
      last: [4.5, 3.4167],
    },
    {
      name: "after 2.5 units down",
      from: [4.5, 2.875],
      facing: "down",
      wall: undefined,
      ticks: 15,
      last: [4.5, 5.2083],
    },
    {
      name: "at a wall on its way to the right",
      from: [2.55, 3.75],
      facing: "right",
      wall: [4, 3],
      ticks: 9,
      last: [3.8833, 3.75],
    },
    {
      name: "at a wall on its way up",
      from: [4.5, 3.75],
      facing: "up",
      wall: [4, 1],
      ticks: 11,
      last: [4.5, 2.0833],
    },
    {
      name: "at the edge of the map",
      from: [1.05, 3.75],
      facing: "left",
      wall: undefined,
      ticks: 7,
      last: [0.05, 3.75],
    },
    {
      name: "after 2.5 units along a wall right below the critter's feet",
      from: [2.5, 4],
      facing: "right",
      wall: [2, 4],
      ticks: 15,
      last: [4.8333, 4],
    },
  ] as const)("breaks $name", ({ from: [x, y], facing, wall, ticks, last }) => {
    const walls = new Grid(10, 8);
    if (wall) {
      walls.setSolid(wall[0], wall[1], true);
    }
    const pot = new ThrownPot(new Vec(x, y), facing);
    const seen: Vec[] = [];

    while (pot.fly(1 / 60, walls)) {
      seen.push(pot.at(pot.flown).pos);
    }

    // It breaks on the tick after the last one on which it was seen.
    expect(seen).toHaveLength(ticks - 1);
    expect(seen.at(-1)?.x).toBeCloseTo(last[0], 3);
    expect(seen.at(-1)?.y).toBeCloseTo(last[1], 3);
  });
});
