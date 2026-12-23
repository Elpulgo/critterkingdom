import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { type Actors, createActors } from "../../src/app/actors.ts";
import { sessionPieces } from "../../src/app/sessionPieces.ts";
import { parseSpecies } from "../../src/rules/critter/species.ts";
import { Vec } from "../../src/rules/geom/geom.ts";
import type { Commands } from "../../src/rules/input/commands.ts";
import { parseCatalog } from "../../src/rules/inventory/catalog.ts";
import { parseQuest } from "../../src/rules/quest/definition.ts";
import {
  createSession,
  type Session,
} from "../../src/rules/session/session.ts";
import { parseMap } from "../../src/rules/world/tilemap.ts";

const TICK = 1 / 60;

/** Reads one of the game's own files, such as "data/items.json". */
function shipped(path: string): unknown {
  const file = new URL(`../../../assets/${path}`, import.meta.url);
  return JSON.parse(readFileSync(file, "utf8"));
}

const meadow = parseMap(shipped("maps/meadow.tmj"));
const items = parseCatalog(shipped("data/items.json"));
const species = parseSpecies(shipped("critters.json"));
const quests = [parseQuest(shipped("data/quests/fix_bridge.json"))];

const NO_COMMANDS: Commands = {
  move: new Vec(0, 0),
  paw: false,
  backpack: false,
};

/** Puts the critter on a spawn of the meadow, or else on the default one. */
function enterMeadow(session: Session, spawn?: string): Actors {
  return createActors(meadow, () => 0.5, {
    entrance: spawn === undefined ? undefined : meadow.spawn(spawn),
    pieces: sessionPieces(session, "meadow", items, species),
  });
}

/** Taps a spot, and gives the critter time to walk there. */
function walkTo({ player, update }: Actors, point: Vec): void {
  update(TICK, { ...NO_COMMANDS, pointer: { point } });
  for (let ticks = 0; ticks < 20 / TICK && player.target(); ticks++) {
    update(TICK, NO_COMMANDS);
  }
  expect(player.pos).toEqual(point);
}

/**
 * Steers one way for two seconds, or until the critter stands in a warp. Returns
 * the map that the warp leads to.
 */
function steer({ player, update }: Actors, move: Vec): string | undefined {
  for (let ticks = 0; ticks < 2 / TICK; ticks++) {
    update(TICK, { ...NO_COMMANDS, move });
    const warp = meadow.warpAt(player.pos);
    if (warp) {
      return warp.targetMap;
    }
  }
  return undefined;
}

it.each([
  { who: "without a companion or a lantern", way: "is stopped at" },
  // It fetches things, and lights nothing.
  { who: "with a frog", companion: "frog", way: "is stopped at" },
  { who: "with a firefly", companion: "firefly", way: "gets into" },
  { who: "with a lantern", held: { lantern: 1 }, way: "gets into" },
])(
  "a critter $who that walks from the start of the meadow $way the glow cave",
  ({ companion, held, way }) => {
    const session = createSession(quests, items, { companion, items: held });
    const actors = enterMeadow(session);
    walkTo(actors, new Vec(35.5, 8));

    const entered = steer(actors, new Vec(1, 0));

    if (way === "gets into") {
      expect(entered).toBe("glow_cave");
    } else {
      expect(entered).toBeUndefined();
      // Against the rocks in cell 37, 7, with half the feet box, 0.375, in front.
      expect(actors.player.pos.x).toBeCloseTo(36.625, 9);
    }
  },
);

it("the bridge to the woods is shut until Fix the Bridge is done, and opens on the next tick", () => {
  const BRIDGE = 171;
  const UP = new Vec(0, -1);
  const session = createSession(quests, items);
  const actors = enterMeadow(session, "from_woods");
  session.startQuest("fix_bridge");
  for (let planks = 0; planks < 3; planks++) {
    session.give("plank");
  }

  expect(steer(actors, UP)).toBeUndefined();
  // Against the bottom of the bridge, row 2, with the feet box 0.625 high.
  expect(actors.player.pos.y).toBeCloseTo(3.625, 9);
  expect(actors.gateClosed(BRIDGE)).toBe(true);

  session.talkTo("beaver_woodcutter");
  expect(session.questStatus("fix_bridge")).toBe("done");
  actors.update(TICK, NO_COMMANDS);

  expect(actors.gateClosed(BRIDGE)).toBe(false);
  expect(steer(actors, UP)).toBe("woods");
});
