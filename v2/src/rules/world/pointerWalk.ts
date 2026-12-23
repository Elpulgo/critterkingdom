import { enemyBox } from "../combat/behaviour";
import { hurtBox } from "../combat/boxes";
import { toward } from "../entity/facing";
import { INTERACT_REACH } from "../entity/interact";
import type { Player } from "../entity/player";
import type { Rect, Vec } from "../geom/geom";
import type { Commands, TapTarget } from "../input/commands";
import type { Cell, Grid } from "./collision";
import { cellAt, fitInCell, planRoute } from "./route";

export interface PointerWalkOptions {
  /**
   * Ignores a pointer that is already held on the first tick, until it is let
   * go. For a critter that arrives on a map: the press that led it there would
   * walk it straight back. A direction still counts.
   */
  readonly awaitRelease?: boolean;
}

/**
 * Walks the critter to where the player taps or holds the pointer. It remembers
 * the press under way from tick to tick, so one PointerWalk serves one player.
 */
export class PointerWalk {
  /** Whether the pointer was held on the tick before. */
  private wasHeld: boolean;
  /**
   * Whether the last press walks to no point: it was on a target, or it began
   * before this walk did.
   */
  private ignoresPoint: boolean;
  /** What the critter walks to because it was tapped. */
  private target?: TapTarget;
  /** Whether the tick before sent the critter on its way to the target. */
  private onTheWay = false;
  /**
   * The cell that the route to the pointer was planned for, and whether that
   * route ends on the pointer; undefined when the last walk was to a target.
   */
  private planned?: { cell: Cell; toTap: boolean };

  constructor({ awaitRelease = false }: PointerWalkOptions = {}) {
    // As if the pointer went down on an earlier tick, so that it is no press.
    this.wasHeld = awaitRelease;
    this.ignoresPoint = awaitRelease;
  }

  /**
   * Turns the commands of one tick into where the player walks. Call it on every
   * tick, before the player's update.
   *
   * A direction ends every walk. A press on a target walks straight to it, also
   * after the pointer lets go, until a wall stops the critter. Any other press
   * walks around the solid cells of grid to the point, clamped to area, and
   * follows the pointer while it is held.
   *
   * Returns the tapped target on the one tick that finds the critter within
   * INTERACT_REACH of it. The critter then stands still and faces it. A tapped
   * enemy is chased instead: it is returned on every tick on which a swing
   * straight at it would hit, while the critter stands still, and is walked to
   * again when it gets away, until it is defeated.
   */
  steer(
    player: Player,
    commands: Commands,
    grid: Grid,
    area: Rect,
  ): TapTarget | undefined {
    const { move, pointer } = commands;
    const pressed = pointer !== undefined && !this.wasHeld;
    this.wasHeld = pointer !== undefined;
    if (pressed) {
      this.target = pointer.target;
      this.onTheWay = false;
      this.ignoresPoint = this.target !== undefined;
    }

    if (!move.isZero()) {
      this.target = undefined;
      // The player's update keeps its route during a swing, whatever the
      // direction, and would walk on along it afterwards.
      player.walkAlong([]);
      return undefined;
    }
    if (this.target?.defeated) {
      this.giveUp(player);
    }
    if (this.target) {
      return this.walkToTarget(player, this.target);
    }
    if (pointer && !this.ignoresPoint) {
      this.walkToPoint(player, area.clamp(pointer.point), grid);
    }
    return undefined;
  }

  /** Stops the critter where it is and forgets what was tapped. */
  giveUp(player: Player): void {
    this.target = undefined;
    player.walkAlong([]);
  }

  /** Walks on to the tapped target, and returns it while it is in reach. */
  private walkToTarget(
    player: Player,
    target: TapTarget,
  ): TapTarget | undefined {
    if (target.kind === "enemy") {
      if (player.reaches(hurtBox(enemyBox(target.pos)))) {
        this.onTheWay = false;
        player.walkAlong([]);
        return target;
      }
    } else {
      const way = target.pos.sub(player.pos);
      if (way.len() <= INTERACT_REACH) {
        this.giveUp(player);
        player.facing = toward(player.facing, way);
        return target;
      }
    }
    if (this.onTheWay && !player.target()) {
      // A wall ended the walk that an earlier tick began.
      this.target = undefined;
      return undefined;
    }
    player.walkTo(target.pos);
    this.onTheWay = true;
    this.planned = undefined;
    return undefined;
  }

  /**
   * Walks to a point inside the walkable area. A route is only planned when the
   * critter is not walking or the point is in another cell than before;
   * otherwise the end of the route follows the point.
   */
  private walkToPoint(player: Player, point: Vec, grid: Grid): void {
    const cell = cellAt(grid, point);
    const planned = this.planned;
    if (
      player.target() &&
      planned?.cell.col === cell.col &&
      planned.cell.row === cell.row
    ) {
      if (planned.toTap) {
        player.retarget(fitInCell(grid, point));
      }
      return;
    }
    const { route, toTap } = planRoute(grid, player.pos, point);
    player.walkAlong(route);
    this.planned = { cell, toTap };
  }
}
