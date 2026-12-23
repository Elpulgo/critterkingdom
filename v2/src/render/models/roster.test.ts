import { readdirSync, readFileSync } from "node:fs";
import { Color, Mesh, Vector3 } from "three";
import { expect, it } from "vitest";
import { PALETTE } from "../palette";
import type { CharacterState } from "../sprites/characterSprite";
import { PLAYABLE_CRITTER_TRIANGLE_BUDGET } from "./budgets";
import { type CharacterModel, createCharacterModel } from "./characterModel";
import { ROSTER } from "./roster";

const rigs = new URL("../../../../assets/data/rigs/", import.meta.url);

/** Every critter that a player can be has a rig. */
const playableIds = readdirSync(rigs).map((file) => file.replace(".json", ""));

const standing: CharacterState = {
  position: { x: 0, y: 0, z: 0 },
  facing: "down",
  walking: false,
  face: "default",
  lift: 0,
  dtSeconds: 0,
};

/** A playable critter as the game has it, with its shipped rig. */
function createPlayable(id: string, coatId?: string): CharacterModel {
  const description = ROSTER.playable.find((critter) => critter.id === id);
  if (description === undefined) {
    throw new Error(`The roster has no playable critter "${id}".`);
  }
  const rig: unknown = JSON.parse(
    readFileSync(new URL(`${id}.json`, rigs), "utf8"),
  );
  const coat = coatId === undefined ? undefined : { species: id, coatId };
  return createCharacterModel(description, { rig, coat });
}

/** The colour of each vertex. */
function colorsOf({ mesh }: CharacterModel): number[] {
  const { color } = mesh.geometry.attributes;
  return Array.from({ length: color.count }, (_, vertex) =>
    new Color().fromBufferAttribute(color, vertex).getHex(),
  );
}

it.each(playableIds)(
  "draws %s in one call, in palette colours and within the triangle budget",
  (id) => {
    const model = createPlayable(id);
    const { mesh } = model;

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
    const palette = new Set<number>(Object.values(PALETTE));
    expect(colorsOf(model).filter((hex) => !palette.has(hex))).toEqual([]);
  },
);

it.each(playableIds)(
  "keeps %s whole and its feet above the ground in every motion",
  (id) => {
    const model = createPlayable(id);
    const { mesh, update } = model;
    const { skinIndex } = mesh.geometry.attributes;
    const feet = ["foot_left", "foot_right"].map((name) =>
      mesh.skeleton.bones.findIndex((bone) => bone.name === name),
    );
    /** How many vertices are nowhere, and the height of the lowest sole. */
    const look = () => {
      mesh.updateMatrixWorld(true);
      const point = new Vector3();
      let [lost, sole] = [0, Infinity];
      for (let vertex = 0; vertex < skinIndex.count; vertex++) {
        const { x, y, z } = mesh.getVertexPosition(vertex, point);
        lost += Number.isFinite(x + y + z) ? 0 : 1;
        if (feet.includes(skinIndex.getX(vertex))) {
          sole = Math.min(sole, y);
        }
      }
      return { lost, sole };
    };

    const dtSeconds = 0.07;
    for (const motion of ["idle", "walk", "swing", "hurt", "nap"] as const) {
      for (let seconds = 0; seconds <= 5; seconds += dtSeconds) {
        update({
          ...standing,
          dtSeconds,
          walking: motion === "walk",
          action:
            motion === "idle" || motion === "walk"
              ? undefined
              : { name: motion, seconds },
        });

        const { lost, sole } = look();
        expect(lost, `${motion} at ${seconds} s`).toBe(0);
        // Far less than anybody can see, for the rounding of the vertices.
        expect(sole, `${motion} at ${seconds} s`).toBeGreaterThan(-1e-6);
        // It would be Infinity without any feet.
        expect(sole, `${motion} at ${seconds} s`).toBeLessThan(1);
      }
    }
  },
);

it.each(playableIds)("gives %s other colours in a grey coat", (id) => {
  const first = colorsOf(createPlayable(id));

  expect(colorsOf(createPlayable(id, "grey"))).not.toEqual(first);
});
