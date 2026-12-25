import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { sessionFight } from "../../src/app/sessionFight.ts";
import { sessionPieces } from "../../src/app/sessionPieces.ts";
import type { TimeOfDay } from "../../src/rules/critter/species.ts";
import { startDialogue } from "../../src/rules/dialogue/runner.ts";
import type { Rect, Vec } from "../../src/rules/geom/geom.ts";
import type { Change } from "../../src/rules/quest/log.ts";
import {
  MemoryStore,
  readSave,
  writeSave,
} from "../../src/rules/save/store.ts";
import {
  createSession,
  restoreSession,
  type Session,
} from "../../src/rules/session/session.ts";
import { talkRules } from "../../src/rules/session/talkRules.ts";
import { type Cell, cellRange } from "../../src/rules/world/collision.ts";
import { createGates } from "../../src/rules/world/gates.ts";
import type { Warp } from "../../src/rules/world/markers.ts";
import { findPath } from "../../src/rules/world/path.ts";
import type { PuzzlePiece } from "../../src/rules/world/puzzle.ts";
import { cellAt, standingCell } from "../../src/rules/world/route.ts";
import { blockPiece, standingWalls } from "../../src/rules/world/walls.ts";
import { readContent } from "./readContent.ts";

const assetsDir = fileURLToPath(new URL("../../../assets", import.meta.url));

type Completed = Extract<Change, { kind: "completed" }>;

/** Cells from the first to the last, both included. */
interface Cells {
  readonly min: Cell;
  readonly max: Cell;
}

function cellsOf(rect: Rect): Cells {
  const { minCol, minRow, maxCol, maxRow } = cellRange(rect);
  return {
    min: { col: minCol, row: minRow },
    max: { col: maxCol, row: maxRow },
  };
}

/**
 * A game on the shipped content, as the player plays it but without a screen.
 * Everything the player goes to must be within reach on foot, past the walls,
 * gates, brambles, water and doors that are closed at that moment. The fights
 * and puzzles themselves are not played: the session is told that they are won,
 * and a room that locks its doors for a fight counts as cleared.
 */
function startGame() {
  const content = readContent(assetsDir);
  const quests = [...content.quests.values()].map(({ value }) => value);
  const catalog = content.items.value;
  const species = content.critters.value;

  let time: TimeOfDay = "day";
  const timeOfDay = () => time;
  const map = () => content.gameMaps.get(mapName)!.value;
  const pieces = () => sessionPieces(session, mapName, catalog, species);
  const completed: Completed[] = [];
  let session = play(createSession(quests, catalog, {}, timeOfDay));
  let mapName = "village";
  let cell = arrive("start");

  /** What the game does with a session, new or loaded, before play goes on. */
  function play(started: Session): Session {
    started.setSpecies(species.map(({ id }) => id));
    started.onChange((change) => {
      if (change.kind === "completed") {
        completed.push(change);
      }
    });
    return started;
  }

  function arrive(spawn: string): Cell {
    return standingCell(map().collision, map().spawn(spawn)!);
  }

  function isOpen({ objectId, kind, key, puzzle }: PuzzlePiece): boolean {
    const { brambleCut, holds, doorOpened, puzzleSolved } = pieces();
    switch (kind) {
      case "bramble":
        return brambleCut(objectId);
      case "shallow_water":
        return holds("wade");
      case "door":
        return key ? doorOpened(objectId) : puzzleSolved(puzzle);
      default:
        return false;
    }
  }

  /** The first of the cells that the critter can walk to now. */
  function reachable({ min, max }: Cells): Cell | undefined {
    const walls = standingWalls(map());
    map()
      .puzzles.filter(isOpen)
      .forEach((piece) => blockPiece(walls, piece, false));
    createGates(map().gates, walls).update(pieces().gateOpen);
    for (let row = min.row; row <= max.row; row++) {
      for (let col = min.col; col <= max.col; col++) {
        if (findPath(walls, cell, { col, row })) {
          return { col, row };
        }
      }
    }
    return undefined;
  }

  function walkTo(what: string, cells: Cells): void {
    const reached = reachable(cells);
    if (!reached) {
      throw new Error(`the critter cannot get to ${what} on ${mapName}`);
    }
    cell = reached;
  }

  function walkOnto(what: string, pos: Vec): void {
    const spot = cellAt(map().collision, pos);
    walkTo(what, { min: spot, max: spot });
  }

  /** Walks to a piece, or next to it when it stands in the way. */
  function walkUpTo({ kind, min, max }: PuzzlePiece): void {
    walkTo(kind, {
      min: { col: min.col - 1, row: min.row - 1 },
      max: { col: max.col + 1, row: max.row + 1 },
    });
  }

  function warpTo(target: string): Warp {
    return map().warps.find(({ targetMap }) => targetMap === target)!;
  }

  return {
    session: () => session,
    completed,

    canGo(target: string): boolean {
      return reachable(cellsOf(warpTo(target).rect)) !== undefined;
    },

    /** Walks along the maps, each through a warp of the one before it. */
    go(...targets: string[]): void {
      for (const target of targets) {
        const { rect, targetSpawn } = warpTo(target);
        walkTo(`the way to ${target}`, cellsOf(rect));
        mapName = target;
        cell = arrive(targetSpawn);
        session.enterArea(target);
      }
    },

    /** Sleeps in the bed of the house until it is night. */
    sleep(): void {
      expect(mapName).toBe("house");
      time = "night";
    },

    /**
     * Has a whole conversation, with the first answer to every question, which
     * says yes to an offer. Returns the line it opens with.
     */
    talk(npc: string): string {
      walkOnto(npc, map().npcs.find(({ id }) => id === npc)!.pos);
      const rules = talkRules(session, timeOfDay);
      const dialogue = content.dialogues.get(npc)!.value;
      const talk = startDialogue(dialogue, rules, rules);
      const opening = talk.line()!.text;
      session.talkTo(npc);
      while (!talk.done()) {
        if (talk.choices().length > 0) {
          talk.choose(0);
        } else {
          talk.advance();
        }
      }
      return opening;
    },

    /** Picks up every item of this kind that lies on the map now. */
    pickUp(itemId: string): void {
      for (const item of map().items) {
        const key = { map: mapName, objectId: item.objectId };
        if (item.itemId === itemId && session.itemShown(key, item.quest)) {
          walkOnto(itemId, item.pos);
          session.collect(key, itemId);
        }
      }
    },

    /** Defeats every enemy of this kind on the map. */
    defeat(enemyId: string): void {
      for (const enemy of map().enemies) {
        if (enemy.enemyId === enemyId) {
          walkOnto(enemyId, enemy.pos);
          session.defeatEnemy(enemyId);
        }
      }
    },

    /** Befriends a wild critter where it lives, and lets it come along. */
    befriendWild(id: string): void {
      const { habitat, activeAt } = species.find((kind) => kind.id === id)!;
      expect(activeAt).toContain(time);
      const zone = map().spawnZones.find((zone) => zone.habitat === habitat)!;
      walkTo(id, cellsOf(zone.rect));
      session.befriend(id, [], "");
      session.setCompanion(id);
    },

    cutBramble(): void {
      const bramble = map().puzzles.find(({ kind }) => kind === "bramble")!;
      walkUpTo(bramble);
      expect(pieces().holds("cut_bramble")).toBe(true);
      pieces().onBrambleCut(bramble.objectId);
    },

    solvePuzzle(puzzle: string): void {
      map()
        .puzzles.filter((piece) => piece.puzzle === puzzle)
        .forEach(walkUpTo);
      pieces().onSolved(puzzle);
    },

    /** Takes the key out of its pot, and opens the door that needs one. */
    unlockDoor(): void {
      const { puzzles } = map();
      const pot = puzzles.find(({ holds }) => holds === "key")!;
      walkUpTo(pot);
      session.collect({ map: mapName, objectId: pot.objectId }, pot.holds);
      const door = puzzles.find(({ key }) => key)!;
      walkUpTo(door);
      expect(pieces().unlockDoor(door.objectId)).toBe(true);
    },

    befriendBoss(id: string): void {
      walkOnto(id, map().bosses.find(({ bossId }) => bossId === id)!.pos);
      const fight = sessionFight(session, {
        definitions: content.enemies.value,
        bossRewards: content.bossRewards.value,
        preset: "explorer",
        paused: () => false,
      });
      fight.needs.onBossBefriended!(id);
    },

    /** Saves, closes the game, and starts it again from the save by day. */
    saveAndLoad(): void {
      // Stands for the browser's storage.
      const store = new MemoryStore();
      writeSave(store, "slot-1", {
        critter: { name: "Kit", species: "fox", colour: "orange" },
        preset: "explorer",
        progress: {
          map: mapName,
          x: cell.col + 0.5,
          y: cell.row + 0.5,
          session: session.snapshot(),
        },
      });
      const progress = readSave(store, "slot-1").progress!;
      time = "day";
      session = play(
        restoreSession(quests, catalog, progress.session, timeOfDay),
      );
      mapName = progress.map;
      cell = { col: Math.floor(progress.x), row: Math.floor(progress.y) };
    },
  };
}

it("plays all six quests to the end in one game, in the order the gates allow, across a save and a load", () => {
  const game = startGame();

  // The log has room for the main quest and two side quests at a time.
  expect(game.talk("mayor_owl")).toBe("mayor.tree.offer.1");
  expect(game.talk("baker_badger")).toBe("baker.pie.offer.1");
  expect(game.talk("grandma_hedgehog")).toBe("grandma.hat.offer.1");
  expect(game.canGo("tree_roots")).toBe(false);

  game.go("meadow");
  game.pickUp("grandmas_hat");
  game.pickUp("berry");
  expect(game.canGo("glow_cave")).toBe(false);
  expect(game.canGo("woods")).toBe(false);

  game.go("village");
  expect(game.talk("grandma_hedgehog")).toBe("grandma.hat.found.1");
  expect(game.talk("baker_badger")).toBe("baker.pie.found.1");
  expect(game.talk("baker_badger")).toBe("baker.slimes.offer.1");
  expect(game.talk("pip_mouse")).toBe("pip.dark.offer.1");

  game.go("meadow");
  game.defeat("sulky_slime");
  game.go("village", "house");
  game.sleep();
  game.go("village", "meadow");
  game.befriendWild("firefly");
  game.go("village");
  expect(game.talk("baker_badger")).toBe("baker.slimes.done.1");
  expect(game.talk("pip_mouse")).toBe("pip.dark.thanks.1");

  game.go("meadow");
  expect(game.talk("beaver_woodcutter")).toBe("beaver.bridge.offer.1");
  game.pickUp("plank");
  expect(game.talk("beaver_woodcutter")).toBe("beaver.bridge.found.1");

  // The firefly lights the cave.
  game.go("glow_cave");
  game.solvePuzzle("glow_block");
  game.befriendBoss("grumbling_grub");

  game.go("meadow", "woods");
  expect(game.canGo("bramble_thicket")).toBe(false);
  expect(game.canGo("pebble_beach")).toBe(false);
  game.pickUp("snippers");
  game.cutBramble();
  game.go("bramble_thicket");
  game.solvePuzzle("thicket_block");
  game.befriendBoss("bristlecone");

  game.saveAndLoad();
  expect(game.session().itemCount("glow_seed")).toBe(2);

  // Bristlecone's splash boots open the ways through the water.
  game.go("woods", "pebble_beach", "shell_grotto");
  game.solvePuzzle("grotto_steps");
  game.befriendBoss("cranky_crab");

  game.go("pebble_beach", "woods", "meadow", "village", "tree_roots");
  game.solvePuzzle("roots_block");
  game.unlockDoor();
  game.befriendBoss("queen_grumblebee");

  game.go("village");
  expect(game.talk("mayor_owl")).toBe("mayor.tree.found.1");
  expect(game.talk("mayor_owl")).toBe("mayor.tree.done.1");

  // Every completed quest is one celebration.
  expect(game.completed.map(({ quest, reward }) => [quest, reward])).toEqual([
    ["missing_hat", { sticker: "hat_hero", item: "cookie" }],
    ["berry_pie", { sticker: "pie_helper", item: "cookie" }],
    ["slimes_in_the_berry_patch", { sticker: "slime_calmer", item: "cookie" }],
    ["scared_mouse", { sticker: "mouse_friend", item: "cookie" }],
    ["fix_bridge", { sticker: "", item: "" }],
    ["sleepy_tree", { sticker: "tree_waker", item: "leaf_crown" }],
  ]);
  const session = game.session();
  for (const { quest } of game.completed) {
    expect(session.questStatus(quest), quest).toBe("done");
  }
  // Mayor Owl has the four glow seeds and Beaver Woodcutter the three planks. Four
  // of the five berries went to the bosses.
  const held = session.inventory().items();
  expect(
    Object.fromEntries(held.map(({ item, count }) => [item.id, count])),
  ).toEqual({
    berry: 1,
    big_petal: 2,
    cookie: 4,
    glow_hat: 1,
    grandmas_hat: 1,
    leaf_crown: 1,
    snippers: 1,
    splash_boots: 1,
  });
  expect(session.weapons()).toEqual(["sturdy_stick", "sparkle_wand"]);
  expect(session.stickers().sort()).toEqual([
    "bristlecone",
    "cranky_crab",
    "firefly",
    "grumbling_grub",
    "hat_hero",
    "mouse_friend",
    "pie_helper",
    "queen_grumblebee",
    "slime_calmer",
    "tree_waker",
  ]);
});
