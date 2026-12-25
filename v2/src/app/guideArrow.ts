import type { PerspectiveCamera } from "three";
import { screenPoint } from "../render/screenPoint";
import { Rect, Vec } from "../rules/geom/geom";
import type { Atlas, Here } from "../rules/guide/guide";
import type { Entry } from "../rules/quest/log";
import type { Session } from "../rules/session/session";
import {
  type Arrow,
  ARROW_MARGIN,
  ARROW_RADIUS,
  avoidRects,
  joinNear,
  placeArrow,
} from "../rules/ui/arrow";
import { hudLayout, type OverlaySize } from "../rules/ui/hudLayout";
import { trackerRowBoxes, trackerRows } from "../rules/ui/tracker";
import { toWorld } from "../rules/world/space";
import type { GameMap } from "../rules/world/tilemap";
import type { ActorItems, Actors } from "./actors";

/** Farther than any screen is wide or high, in CSS pixels. */
const FAR_AWAY = 1e6;

/** What guideArrow has to know of the picture and of the HUD over it. */
export interface ArrowView {
  /** Tells how high the ground is. */
  readonly map: Pick<GameMap, "heightAt">;
  /** Where the critter's feet are on the floor plan. */
  readonly critter: Vec;
  readonly camera: PerspectiveCamera;
  /** The size of the canvas, in CSS pixels. */
  readonly canvas: OverlaySize;
  /**
   * The overlay that the HUD is in: its size, and where its top left corner is on
   * the canvas.
   */
  readonly overlay: OverlaySize & {
    readonly left: number;
    readonly top: number;
  };
  /** The petals that the HUD has room for. */
  readonly maxPetals: number;
  /** The rows that the quest tracker shows. */
  readonly questCount: number;
  /** The stars in the row of the boss that fights; left out without one. */
  readonly bossStars?: number;
}

/**
 * Where the arrow leads from while the critter is on the map with this name: the
 * items and actors are those of that map, and the session knows which items lie on
 * the other maps.
 */
export function hereOn(
  mapName: string,
  session: Session,
  items: Pick<ActorItems, "shown">,
  actors: Pick<Actors, "player" | "tapTargets">,
): Here {
  return {
    map: mapName,
    get player() {
      return actors.player.pos;
    },
    npcPos: (id) =>
      actors.tapTargets.find(
        (target) => target.kind === "villager" && target.id === id,
      )?.pos,
    itemShown: (map, spawn) =>
      map === mapName
        ? items.shown(spawn)
        : session.itemShown({ map, objectId: spawn.objectId }, spawn.quest),
  };
}

/**
 * Where on the floor plan of the open map the current step of the top quest in the
 * tracker leads to: its goal, or the middle of the warp to take when the goal is on
 * another map. Undefined when no quest is active, when the step has no goal to walk
 * to and when no way leads there.
 */
export function guideTarget(
  atlas: Atlas,
  entries: readonly Entry[],
  here: Here,
): Vec | undefined {
  const top = trackerRows(entries).at(0);
  const entry = entries.find(({ quest }) => quest.id === top?.quest);
  return entry && atlas.target(entry.quest.steps[entry.step], here);
}

/**
 * The arrow that leads to a target on the floor plan, in CSS pixels of the
 * overlay. It keeps clear of the quest tracker, the petals, the buttons
 * and the stars of a boss.
 */
export function guideArrow(target: Vec, view: ArrowView): Arrow {
  const { overlay, maxPetals, questCount, bossStars } = view;
  const screen = new Rect(
    new Vec(0, 0),
    new Vec(overlay.width, overlay.height),
  );
  const shown = shownAt(target, view) ?? shownFarAway(target, view);

  const layout = hudLayout(overlay, maxPetals, bossStars);
  const { petals, tracker, backpack, settings, paw } = layout;
  const hud = [
    petals,
    ...trackerRowBoxes(tracker, questCount),
    backpack,
    settings,
    paw,
  ];
  return avoidRects(
    placeArrow(screen, shown, ARROW_MARGIN),
    screen,
    shown,
    ARROW_MARGIN,
    ARROW_RADIUS,
    // On a phone there is no way through between the tracker and the buttons.
    [...joinNear(hud, ARROW_RADIUS), ...starStrip(layout.bossStars, overlay)],
  );
}

/**
 * What the arrow keeps clear of for the row of stars: all of the overlay's width,
 * so that the arrow goes under the row. Beside it, it could go back and forth
 * between the stars and the tracker.
 */
function starStrip(stars: Rect | undefined, overlay: OverlaySize): Rect[] {
  return stars
    ? [new Rect(new Vec(0, stars.min.y), new Vec(overlay.width, stars.max.y))]
    : [];
}

/**
 * Where the ground at a point of the floor plan shows in the overlay, or
 * undefined when it is not in front of the camera.
 */
function shownAt(
  point: Vec,
  { map, camera, canvas, overlay }: ArrowView,
): Vec | undefined {
  const height = map.heightAt(Math.floor(point.x), Math.floor(point.y));
  return screenPoint(
    camera,
    toWorld(point, height),
    canvas.width,
    canvas.height,
  )?.sub(new Vec(overlay.left, overlay.top));
}

/**
 * A place far outside the overlay, the way from the critter to the target. The
 * camera never turns, so right and down on the floor plan are right and down on
 * the screen.
 */
function shownFarAway(target: Vec, view: ArrowView): Vec {
  const { critter, overlay } = view;
  // The camera follows the critter, so it is always in front of it.
  const from =
    shownAt(critter, view) ?? new Vec(overlay.width / 2, overlay.height / 2);
  return from.add(target.sub(critter).normalized().scale(FAR_AWAY));
}
