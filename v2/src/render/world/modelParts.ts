/** What the models that stand on a map are built from, in world units. */
import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { PaletteColor } from "../palette";

/** A piece of a model in one flat colour. */
export interface Part {
  readonly geometry: BufferGeometry;
  readonly color: PaletteColor;
}

/**
 * The parts as one geometry with a colour for each vertex. What reaches below
 * the ground at y = 0 is cut off flat.
 */
export function mergeParts(parts: readonly Part[]): BufferGeometry {
  const merged = mergeGeometries(
    parts.map(({ geometry, color }) => {
      // Primitives differ in having an index, and only alike ones can merge.
      const flat = geometry.index ? geometry.toNonIndexed() : geometry;
      flat.deleteAttribute("uv");
      const { count } = flat.getAttribute("position");
      // Color turns the hex number into the linear values three.js lights with.
      const rgb = new Color(color).toArray();
      return flat.setAttribute(
        "color",
        new Float32BufferAttribute(Array(count).fill(rgb).flat(), 3),
      );
    }),
  );
  const position = merged.getAttribute("position");
  for (let vertex = 0; vertex < position.count; vertex++) {
    position.setY(vertex, Math.max(0, position.getY(vertex)));
  }
  merged.computeVertexNormals();
  return merged;
}

export function part(geometry: BufferGeometry, color: PaletteColor): Part {
  return { geometry, color };
}

/** A box with the middle of its underside on the origin. */
export function box(
  width: number,
  height: number,
  depth: number,
): BufferGeometry {
  return new BoxGeometry(width, height, depth).translate(0, height / 2, 0);
}

/** An upright pole that starts at the ground. */
export function trunk(
  top: number,
  bottom: number,
  height: number,
): BufferGeometry {
  return new CylinderGeometry(top, bottom, height, 7).translate(
    0,
    height / 2,
    0,
  );
}

/** A round shape for leaves, around the origin. */
export function ball(radius: number): BufferGeometry {
  return new IcosahedronGeometry(radius, 1);
}

/** A rough shape with few faces, around the origin. */
export function stone(radius: number): BufferGeometry {
  return new IcosahedronGeometry(radius, 0);
}
