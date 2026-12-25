import { Matrix4, Quaternion, Vector3 } from "three";
import { expect, it } from "vitest";
import { buildPropGeometry, buildPropMeshes } from "./propModels";
import {
  PROP_MODELS,
  type PropModel,
  type PropPlacement,
} from "./propPlacement";

function placementOf(
  model: PropModel,
  changes: Partial<PropPlacement> = {},
): PropPlacement {
  return {
    model,
    position: { x: 0, y: 0, z: 0 },
    rotationY: 0,
    scale: { x: 1, y: 1, z: 1 },
    ...changes,
  };
}

it("draws all props of a model with one mesh, and nothing for a model without props", () => {
  const meshes = buildPropMeshes([
    placementOf("bush"),
    placementOf("tree"),
    placementOf("bush"),
    placementOf("bush"),
  ]);

  const counts = meshes.map(({ name, count }) => [name, count]);
  expect(Object.fromEntries(counts)).toEqual({ bush: 3, tree: 1 });
  expect(meshes).toHaveLength(2);
});

it("stands each prop at its own place, turned and stretched as placed", () => {
  const [houses] = buildPropMeshes([
    placementOf("house"),
    placementOf("house", {
      position: { x: 4.5, y: 2, z: 7 },
      rotationY: -Math.PI / 2,
      scale: { x: 7, y: 1.5, z: 6 },
    }),
  ]);

  const matrix = new Matrix4();
  houses.getMatrixAt(1, matrix);
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3();
  matrix.decompose(position, rotation, scale);

  expect(position.toArray()).toEqual([4.5, 2, 7]);
  // A quarter turn clockwise seen from above takes the right to the viewer.
  const right = new Vector3(1, 0, 0).applyQuaternion(rotation);
  expect(right.x).toBeCloseTo(0);
  expect(right.y).toBeCloseTo(0);
  expect(right.z).toBeCloseTo(1);
  expect(scale.x).toBeCloseTo(7);
  expect(scale.y).toBeCloseTo(1.5);
  expect(scale.z).toBeCloseTo(6);
});

it.each(PROP_MODELS)("rests a %s on the ground", (model) => {
  const geometry = buildPropGeometry(model);
  geometry.computeBoundingBox();

  expect(geometry.boundingBox?.min.y).toBeCloseTo(0, 5);
});

it("gives a house a base of 1 by 1, so that it fills the rectangle it is stretched to", () => {
  const geometry = buildPropGeometry("house");
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;

  expect(min.x).toBeCloseTo(-0.5);
  expect(max.x).toBeCloseTo(0.5);
  expect(min.z).toBeCloseTo(-0.5);
  expect(max.z).toBeCloseTo(0.5);
});

it.each(PROP_MODELS)("builds a %s from at most 500 triangles", (model) => {
  const corners = buildPropGeometry(model).getAttribute("position").count;

  expect(corners / 3).toBeLessThanOrEqual(500);
});

it("keeps a rug below the ground shadow of a critter that stands on it", () => {
  const geometry = buildPropGeometry("rug");
  geometry.computeBoundingBox();

  // The shadow of a character lies 0.01 above the ground.
  expect(geometry.boundingBox?.max.y).toBeLessThan(0.01);
});
