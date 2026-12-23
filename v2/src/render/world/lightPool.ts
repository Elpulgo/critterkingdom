import { PointLight } from "three";
import { heightUnder } from "../../rules/entity/body";
import { type LightSource, MAX_LIGHTS } from "../../rules/world/lights";
import { toWorld } from "../../rules/world/space";
import type { GameMap } from "../../rules/world/tilemap";
import { mushroomColor, PALETTE, type PaletteColor } from "../palette";

/** How far a light hangs above the ground at its source, in world units. */
const LIGHT_HEIGHT = 1.5;

/**
 * How strong a light is that is on. Together with the dim light of a dark map,
 * it brings the ground right below close to its own palette colour. This and
 * LIGHT_DECAY are starting values for the check on the tablet.
 */
const LIGHT_INTENSITY = 6;

/**
 * How fast a light fades on its way out to its radius. 2 is as in nature; 1
 * makes a wider pool of light with a softer edge.
 */
const LIGHT_DECAY = 1;

/** The colour of the light that the critter carries. */
const LANTERN_COLOR = PALETTE.cream;

/** The point lights of a dark map. */
export interface LightPool {
  /**
   * What to add to the scene: always MAX_LIGHTS lights, because three.js
   * compiles every shader again when a scene gets more or fewer of them.
   */
  readonly lights: readonly PointLight[];
  /**
   * Hangs one light above each of the sources and turns the others off. The
   * pool has no light for a source after the first MAX_LIGHTS.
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
        const height = heightUnder(map, pos) + LIGHT_HEIGHT;
        const { x, y, z } = toWorld(pos, height);
        light.position.set(x, y, z);
        light.distance = radius;
        light.color.set(lightColor(color));
        light.intensity = LIGHT_INTENSITY;
      });
    },
  };
}

/** The colour that a light source's name for it stands for. */
function lightColor(name: string): PaletteColor {
  return name === "lantern" ? LANTERN_COLOR : mushroomColor(name);
}
