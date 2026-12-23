import { Color, Mesh, Vector3 } from "three";
import { expect, it } from "vitest";
import { PALETTE } from "../palette";
import { PLAYABLE_CRITTER_TRIANGLE_BUDGET } from "./budgets";
import {
  type CharacterModel,
  type CharacterModelState,
  createCharacterModel,
} from "./characterModel";
import { ball, piece } from "./kit";
import { FOX } from "./playable";

const standing: CharacterModelState = {
  position: { x: 0, y: 0, z: 0 },
  facing: "down",
  walking: false,
  dtSeconds: 0,
};

/** How high the lowest point of a foot is above the ground, in world units. */
function soleHeight({ mesh }: CharacterModel, foot: string): number {
  mesh.updateMatrixWorld(true);
  const bone = mesh.skeleton.bones.findIndex(({ name }) => name === foot);
  const { skinIndex } = mesh.geometry.attributes;
  const point = new Vector3();
  let lowest = Infinity;
  for (let vertex = 0; vertex < skinIndex.count; vertex++) {
    if (skinIndex.getX(vertex) === bone) {
      lowest = Math.min(lowest, mesh.getVertexPosition(vertex, point).y);
    }
  }
  return lowest;
}

it("paints the fox in palette colours only", () => {
  const { color } = createCharacterModel(FOX).mesh.geometry.attributes;
  const used = new Set<number>();
  for (let vertex = 0; vertex < color.count; vertex++) {
    used.add(new Color().fromBufferAttribute(color, vertex).getHex());
  }

  const palette: number[] = Object.values(PALETTE);
  expect([...used].filter((hex) => !palette.includes(hex))).toEqual([]);
});

it("draws the fox and its shadow in one call, within the triangle budget", () => {
  const { mesh } = createCharacterModel(FOX);

  const meshes: Mesh[] = [];
  mesh.traverse((object) => {
    if (object instanceof Mesh) {
      meshes.push(object);
    }
  });
  expect(meshes).toEqual([mesh]);
  // Each material of a mesh would cost a call of its own.
  expect(mesh.material).not.toBeInstanceOf(Array);
  const { index, attributes } = mesh.geometry;
  expect((index ?? attributes.position).count / 3).toBeLessThanOrEqual(
    PLAYABLE_CRITTER_TRIANGLE_BUDGET,
  );
});

it("keeps both feet of a standing fox on the ground, also after a walk", () => {
  const fox = createCharacterModel(FOX);
  fox.update({ ...standing, walking: true, dtSeconds: 0.075 });

  // Every tenth of a second of one whole breath.
  for (let tick = 0; tick < 24; tick++) {
    fox.update({ ...standing, dtSeconds: 0.1 });
    expect(soleHeight(fox, "foot_left")).toBeCloseTo(0, 6);
    expect(soleHeight(fox, "foot_right")).toBeCloseTo(0, 6);
  }
});

it("lifts the feet of a walking fox in turn, never both at once", () => {
  const fox = createCharacterModel(FOX);
  const heights = Array.from({ length: 8 }, () => {
    // An eighth of the 0.3 seconds that a step with both feet takes.
    fox.update({ ...standing, walking: true, dtSeconds: 0.3 / 8 });
    return {
      left: soleHeight(fox, "foot_left"),
      right: soleHeight(fox, "foot_right"),
    };
  });

  // At its highest a foot is 1 world pixel up, which is 1/16 of a unit.
  expect(heights[1].left).toBeCloseTo(1 / 16, 6);
  expect(heights[5].right).toBeCloseTo(1 / 16, 6);
  for (const { left, right } of heights) {
    expect(Math.min(left, right)).toBeCloseTo(0, 6);
  }
});

it("frees the geometry and the material of a fox that is left behind", () => {
  const { mesh, dispose } = createCharacterModel(FOX);
  const freed: string[] = [];
  mesh.geometry.addEventListener("dispose", () => freed.push("geometry"));
  mesh.material.addEventListener("dispose", () => freed.push("material"));

  dispose();

  expect(freed.sort()).toEqual(["geometry", "material"]);
});

it("rejects a description whose piece names a bone it does not define", () => {
  const winged = {
    ...FOX,
    pieces: () => [
      ...FOX.pieces(),
      piece("wing_left", ball(0, [0.1, 0.1, 0.1], [0, 0.5, 0]), PALETTE.cream),
    ],
  };

  expect(() => createCharacterModel(winged)).toThrow('"wing_left"');
});
