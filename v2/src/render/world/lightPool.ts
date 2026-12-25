import { PointLight } from "three";
import { heightUnder } from "../../rules/entity/body";
import {
  BOSS_LIGHT,
  COMPANION_LIGHT,
  type LightSource,
  MAX_LIGHTS,
} from "../../rules/world/lights";
import { toWorld } from "../../rules/world/space";
import type { GameMap } from "../../rules/world/tilemap";
import { mushroomColor, PALETTE, type PaletteColor } from "../palette";

/**
 * How far a light hangs above the ground at its source, in world units. It must
 * be well clear of the critter with its tallest hat, which is about 2 units: a
 * light inside or right beside the head leaves most of it black and burns out the
 * rest. This and the values below are starting values for the check on the
 * tablet.
 */
const LIGHT_HEIGHT = 3;

/** The same for the light over a boss, which is up to 2.6 units high. */
const BOSS_LIGHT_HEIGHT = 4.5;

/**
 * How far a light hangs from its source towards the camera, in world units, so
 * that it falls on the sides that the camera sees.
 */
const LIGHT_TOWARDS_CAMERA = 1;

/**
 * How strong a light is that is on. A stronger one makes the ground below
 * brighter, but the top of the critter, which is nearer to the light, too bright.
 */
const LIGHT_INTENSITY = 10;

/** The same for the light over a boss, which hangs farther from the ground. */
const BOSS_LIGHT_INTENSITY = 15;

/**
 * The same for the light of the companion. It is weaker, because the companion
 * walks right behind the critter, on which both lights fall.
 */
const COMPANION_LIGHT_INTENSITY = 5;

/**
 * How fast a light fades on its way out to its radius. 2 is as in nature; 1
 * makes a wider pool of light with a softer edge.
 */
const LIGHT_DECAY = 1;

/** The colour of the light that the critter carries. */
const LANTERN_COLOR = PALETTE.cream;

/** The colour of the light over a boss: warmer than the lantern's. */
const BOSS_COLOR = PALETTE.marigold;

/** The colour of the light of a companion: that of the firefly's glow. */
const COMPANION_COLOR = PALETTE.sunnyYellow;

/** The point lights of a dark map. */
export interface LightPool {
  /**
   * What to add to the scene: always MAX_LIGHTS lights, because three.js
   * compiles every shader again when a scene gets more or fewer of them.
   */
  readonly lights: readonly PointLight[];
  /**
   * Hangs one light above each of the sources, a little towards the camera, and
   * turns the others off. The pool has no light for a source after the first
   * MAX_LIGHTS.
   */
  set(sources: readonly LightSource[]): void;
}

/** Makes the lights for a map, all of them off. */
export function createLightPool(map: Pick<GameMap, "heightAt">): LightPool {
  const lights = Array.from(
    { length: MAX_LIGHTS },
    () => new PointLight(PALETTE.white, 0, 0, LIGHT_DECAY),
  );
  return {
    lights,
    set(sources) {
      lights.forEach((light, i) => {
        const source = sources.at(i);
        if (!source) {
          light.intensity = 0;
          return;
        }
        const { pos, radius, color } = source;
        const height = color === BOSS_LIGHT ? BOSS_LIGHT_HEIGHT : LIGHT_HEIGHT;
        const { x, y, z } = toWorld(pos, heightUnder(map, pos) + height);
        light.position.set(x, y, z + LIGHT_TOWARDS_CAMERA);
        light.distance = lightDistance(radius, height);
        light.color.set(lightColor(color));
        light.intensity = lightIntensity(color);
      });
    },
  };
}

/**
 * How far a light must shine, measured from where it hangs, this height above the
 * ground, to reach the ground at the radius from its source on every side, also
 * away from the camera.
 */
function lightDistance(radius: number, height: number): number {
  return Math.hypot(radius + LIGHT_TOWARDS_CAMERA, height);
}

/** How strong the light with this name for its colour is. */
function lightIntensity(name: string): number {
  switch (name) {
    case BOSS_LIGHT:
      return BOSS_LIGHT_INTENSITY;
    case COMPANION_LIGHT:
      return COMPANION_LIGHT_INTENSITY;
    default:
      return LIGHT_INTENSITY;
  }
}

/** The colour that a light source's name for it stands for. */
function lightColor(name: string): PaletteColor {
  switch (name) {
    case "lantern":
      return LANTERN_COLOR;
    case BOSS_LIGHT:
      return BOSS_COLOR;
    case COMPANION_LIGHT:
      return COMPANION_COLOR;
    default:
      return mushroomColor(name);
  }
}
