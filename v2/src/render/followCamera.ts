import { MathUtils, PerspectiveCamera } from "three";
import { Vec } from "../rules/geom/geom";
import { toWorld } from "../rules/world/space";

/** How much the camera sees from the bottom to the top of the picture. */
export const CAMERA_FOV_DEGREES = 40;
/** How far the camera stands from the point it looks at, in world units. */
export const CAMERA_DISTANCE = 12;
/** How steeply the camera looks down; at 90 it would look straight down. */
export const CAMERA_PITCH_DEGREES = 50;
/** How fast the camera catches up: the higher, the closer it follows. */
export const CAMERA_EASE_RATE = 6;
/**
 * How much room, in world units, stays between the middle of whoever must be in
 * view and the side of the picture.
 */
const IN_VIEW_MARGIN = 1;

/** A point on the ground plane, in world units. */
export interface GroundPoint {
  readonly x: number;
  readonly z: number;
}

/** The size of a map in cells, as a GameMap has it. */
export interface MapSize {
  readonly cols: number;
  readonly rows: number;
}

/**
 * How far the camera sees over the ground plane, in world units from the point
 * it looks at.
 */
export interface Footprint {
  /** To each side at the top of the picture, where it sees the widest. */
  readonly halfWidth: number;
  /** Away from the camera, up to the top of the picture. */
  readonly far: number;
  /** Towards the camera, down to the bottom of the picture. */
  readonly near: number;
}

export interface FollowCamera {
  readonly camera: PerspectiveCamera;
  /**
   * Fits the camera to a canvas of this size. Where the new picture would show
   * more than the map, the camera moves back inside at once.
   */
  resize(width: number, height: number): void;
  /**
   * Sets the point to follow. A WorldPoint fits too, but the camera keeps
   * looking at the ground plane, so it does not rise with a point's height.
   * Where the picture is too narrow to show inView as well, as on a phone held
   * upright, the camera follows a point nearer to inView instead.
   */
  setTarget(point: GroundPoint, inView?: GroundPoint): void;
  /** Jumps to the target instead of easing, as when entering a map. */
  snap(): void;
  /** Runs one tick: eases towards the target. */
  update(dtSeconds: number): void;
  /** Places the camera for a frame, alpha of the way between the last two ticks. */
  apply(alpha: number): void;
}

/**
 * What a camera sees of the ground plane when it looks down at a point on it
 * from this distance. The horizon must be out of the picture, so the pitch has
 * to be more than half of the field of view.
 */
export function groundFootprint(
  fovDegrees: number,
  aspect: number,
  pitchDegrees: number,
  distance: number,
): Footprint {
  const halfFov = MathUtils.degToRad(fovDegrees / 2);
  const pitch = MathUtils.degToRad(pitchDegrees);
  const height = distance * Math.sin(pitch);
  const behind = distance * Math.cos(pitch);
  // Along the ray through the middle of the picture's top edge.
  const topRay = height / Math.sin(pitch - halfFov);
  return {
    halfWidth: topRay * Math.sin(halfFov) * aspect,
    far: topRay * Math.cos(pitch - halfFov) - behind,
    near: behind - height / Math.tan(pitch + halfFov),
  };
}

/**
 * The point closest to the target that the camera can look at without showing
 * anything beside the map. On an axis where the camera sees more than the
 * whole map, that is the middle of the map.
 */
export function clampFocus(
  target: GroundPoint,
  { cols, rows }: MapSize,
  { halfWidth, far, near }: Footprint,
): GroundPoint {
  const end = toWorld(new Vec(cols, rows));
  return {
    x: clampAxis(target.x, end.x, halfWidth, halfWidth),
    z: clampAxis(target.z, end.z, far, near),
  };
}

/** Keeps value at least before from 0 and at least after from end. */
function clampAxis(
  value: number,
  end: number,
  before: number,
  after: number,
): number {
  return before + after > end
    ? end / 2
    : MathUtils.clamp(value, before, end - after);
}

/**
 * Where the focus is after easing towards the goal for dtSeconds. It takes the
 * same time however that time is split into ticks, and never passes the goal.
 */
export function easeFocus(
  current: GroundPoint,
  goal: GroundPoint,
  dtSeconds: number,
): GroundPoint {
  return lerp(current, goal, 1 - Math.exp(-CAMERA_EASE_RATE * dtSeconds));
}

function lerp(from: GroundPoint, to: GroundPoint, alpha: number): GroundPoint {
  return {
    x: MathUtils.lerp(from.x, to.x, alpha),
    z: MathUtils.lerp(from.z, to.z, alpha),
  };
}

/**
 * Creates a camera that follows a point from a fixed angle, above it and
 * towards the viewer, and shows nothing beside the map where the map is large
 * enough. Until it gets a target it looks at the middle of the map.
 */
export function createFollowCamera(mapSize: MapSize): FollowCamera {
  const camera = new PerspectiveCamera(CAMERA_FOV_DEGREES, 1, 0.5, 100);
  const pitch = MathUtils.degToRad(CAMERA_PITCH_DEGREES);
  // The angle is the same for every focus, so it is set only here.
  camera.rotation.x = -pitch;
  const above = CAMERA_DISTANCE * Math.sin(pitch);
  const behind = CAMERA_DISTANCE * Math.cos(pitch);

  const middle = toWorld(new Vec(mapSize.cols / 2, mapSize.rows / 2));
  let footprint = footprintOf(camera);
  let target: GroundPoint = middle;
  let mustSee: GroundPoint = middle;
  let focus = goal();
  let previousFocus = focus;

  /** Where the camera would look if it did not ease. */
  function goal(): GroundPoint {
    const side = Math.max(0, halfWidthAtFocus(camera) - IN_VIEW_MARGIN);
    const x = MathUtils.clamp(target.x, mustSee.x - side, mustSee.x + side);
    return clampFocus({ x, z: target.z }, mapSize, footprint);
  }

  return {
    camera,
    resize(width, height) {
      // A page that is not shown can have no size, and then nothing to fit to.
      if (width === 0 || height === 0) {
        return;
      }
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      footprint = footprintOf(camera);
      focus = clampFocus(focus, mapSize, footprint);
      previousFocus = clampFocus(previousFocus, mapSize, footprint);
    },
    setTarget(point, inView = point) {
      target = point;
      mustSee = inView;
    },
    snap() {
      focus = goal();
      previousFocus = focus;
    },
    update(dtSeconds) {
      previousFocus = focus;
      focus = easeFocus(focus, goal(), dtSeconds);
    },
    apply(alpha) {
      const drawn = lerp(previousFocus, focus, alpha);
      camera.position.set(drawn.x, above, drawn.z + behind);
    },
  };
}

function footprintOf({ fov, aspect }: PerspectiveCamera): Footprint {
  return groundFootprint(fov, aspect, CAMERA_PITCH_DEGREES, CAMERA_DISTANCE);
}

/** How far the camera sees to each side of the point it looks at. */
function halfWidthAtFocus({ fov, aspect }: PerspectiveCamera): number {
  return CAMERA_DISTANCE * Math.tan(MathUtils.degToRad(fov / 2)) * aspect;
}
