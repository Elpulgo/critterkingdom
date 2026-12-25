import { readdirSync, readFileSync } from "node:fs";
import { Color, Mesh, Vector3 } from "three";
import { expect, it } from "vitest";
import { coatOf } from "../../rules/avatar/coats";
import { PALETTE } from "../palette";
import {
  BOSS_TRIANGLE_BUDGET,
  PLAYABLE_CRITTER_TRIANGLE_BUDGET,
  SMALL_CHARACTER_TRIANGLE_BUDGET,
} from "./budgets";
import {
  type CharacterModel,
  type CharacterState,
  createCharacterModel,
} from "./characterModel";
import { FOX } from "./playable";
import {
  type CharacterKind,
  describeCharacter,
  describePlayer,
} from "./roster";

const rigs = new URL("../../../../assets/data/rigs/", import.meta.url);

/** Every critter that a player can be has a rig. */
const playableIds = readdirSync(rigs).map((file) => file.replace(".json", ""));

const villagerIds = [
  "mayor_owl",
  "baker_badger",
  "beaver_woodcutter",
  "grandma_hedgehog",
  "pip_mouse",
];

/** The ids in a list of the game's data. */
function idsIn(file: string): string[] {
  const list = JSON.parse(
    readFileSync(
      new URL(`../../../../assets/${file}`, import.meta.url),
      "utf8",
    ),
  ) as { id: string }[];
  return list.map(({ id }) => id);
}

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
  const rig: unknown = JSON.parse(
    readFileSync(new URL(`${id}.json`, rigs), "utf8"),
  );
  const coat = coatId === undefined ? undefined : { species: id, coatId };
  return createCharacterModel(describeCharacter("playable", id), { rig, coat });
}

/** Another character as the game has it: with motions of its own, not a rig. */
function createUnrigged(kind: CharacterKind, id: string): CharacterModel {
  return createCharacterModel(describeCharacter(kind, id));
}

/** How high the lowest point of a foot is above the ground, in world units. */
function soleHeight({ mesh }: CharacterModel, foot: string): number {
  mesh.updateMatrixWorld(true);
  const bone = mesh.skeleton.bones.findIndex(({ name }) => name === foot);
  const { skinIndex } = mesh.geometry.attributes;
  const point = new Vector3();
  let sole = Infinity;
  for (let vertex = 0; vertex < skinIndex.count; vertex++) {
    if (skinIndex.getX(vertex) === bone) {
      sole = Math.min(sole, mesh.getVertexPosition(vertex, point).y);
    }
  }
  return sole;
}

/** The colour of each vertex. */
function colorsOf({ mesh }: CharacterModel): number[] {
  const { color } = mesh.geometry.attributes;
  return Array.from({ length: color.count }, (_, vertex) =>
    new Color().fromBufferAttribute(color, vertex).getHex(),
  );
}

it.each([
  ...playableIds.map((id) => ({
    id,
    create: () => createPlayable(id),
    budget: PLAYABLE_CRITTER_TRIANGLE_BUDGET,
  })),
  ...(
    [
      ["villager", villagerIds, PLAYABLE_CRITTER_TRIANGLE_BUDGET],
      ["wild", idsIn("critters.json"), SMALL_CHARACTER_TRIANGLE_BUDGET],
      ["enemy", idsIn("data/enemies.json"), SMALL_CHARACTER_TRIANGLE_BUDGET],
      ["boss", idsIn("data/bosses.json"), BOSS_TRIANGLE_BUDGET],
    ] as const
  ).flatMap(([kind, ids, budget]) =>
    ids.map((id) => ({ id, create: () => createUnrigged(kind, id), budget })),
  ),
])(
  "draws $id in one call, in palette colours and within the triangle budget",
  ({ create, budget }) => {
    const model = create();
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
      budget,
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

it.each(playableIds)("moves %s for a swing, a hit and a nap", (id) => {
  const model = createPlayable(id);
  const { mesh, update } = model;
  /** Where the vertices of its body and its head are during an action. */
  const poseDuring = (action?: CharacterState["action"]) => {
    update({ ...standing, action });
    mesh.updateMatrixWorld(true);
    return ["body", "head"].map((name) => {
      const bone = mesh.skeleton.bones.findIndex((each) => each.name === name);
      const { skinIndex } = mesh.geometry.attributes;
      return Array.from({ length: skinIndex.count }, (_, vertex) => vertex)
        .filter((vertex) => skinIndex.getX(vertex) === bone)
        .map((vertex) => mesh.getVertexPosition(vertex, new Vector3()));
    });
  };
  const idle = poseDuring();

  // Halfway a swing, halfway the squash of a hit, and anywhere in a nap.
  for (const action of [
    { name: "swing", seconds: 0.125 },
    { name: "hurt", seconds: 0.1 },
    { name: "nap", seconds: 1 },
  ] as const) {
    poseDuring(action).forEach((part, i) => {
      const moved = part.map((at, vertex) => at.distanceTo(idle[i][vertex]));
      // More than a world pixel, 1/16 of a unit, so that a child can see it.
      expect(Math.max(...moved), action.name).toBeGreaterThan(1 / 16);
    });
  }

  // At the start of a hit it is white, too.
  poseDuring({ name: "hurt", seconds: 0.05 });
  expect(mesh.material.emissive.getHex()).toBe(PALETTE.white);

  expect(poseDuring()).toEqual(idle);
});

it("keeps the lower layer of the dancer's tutu below the upper one in a nap", () => {
  const dancer = createPlayable("doll_dancer");
  dancer.update({ ...standing, action: { name: "nap", seconds: 1 } });

  // The upper layer is at 0.47 and the lower one at 0.41. A nap takes 30 % off
  // their heights above the 0.06 that her body is squashed about.
  const { mesh } = dancer;
  mesh.updateMatrixWorld(true);
  const bone = mesh.skeleton.bones.findIndex(({ name }) => name === "tail");
  const { skinIndex } = mesh.geometry.attributes;
  const lower = Array.from({ length: skinIndex.count }, (_, vertex) => vertex)
    .filter((vertex) => skinIndex.getX(vertex) === bone)
    .map((vertex) => mesh.getVertexPosition(vertex, new Vector3()).y);
  const middle = (Math.min(...lower) + Math.max(...lower)) / 2;
  expect(middle).toBeCloseTo(0.06 + 0.35 * 0.7, 6);
});

it.each(playableIds)("gives %s other colours in a grey coat", (id) => {
  const first = colorsOf(createPlayable(id));

  expect(colorsOf(createPlayable(id, "grey"))).not.toEqual(first);
});

it.each(villagerIds)(
  "lifts the feet of a walking %s in turn, and keeps them down when it stands",
  (id) => {
    const villager = createUnrigged("villager", id);
    const stepOn = (walking: boolean, dtSeconds: number) => {
      villager.update({ ...standing, walking, dtSeconds });
      return {
        left: soleHeight(villager, "foot_left"),
        right: soleHeight(villager, "foot_right"),
      };
    };

    // One whole step, after which the walk has fully taken over from standing.
    stepOn(true, 0.3);
    // Eighths of the 0.3 seconds that a step with both feet takes.
    const steps = Array.from({ length: 8 }, () => stepOn(true, 0.3 / 8));
    // At its highest a foot is 1 world pixel up, which is 1/16 of a unit.
    expect(steps[1].left).toBeCloseTo(1 / 16, 6);
    expect(steps[5].right).toBeCloseTo(1 / 16, 6);
    for (const { left, right } of steps) {
      expect(Math.min(left, right)).toBeCloseTo(0, 6);
    }

    // Every tenth of a second of one whole breath.
    for (let tick = 0; tick < 24; tick++) {
      const { left, right } = stepOn(false, 0.1);
      expect(left).toBeCloseTo(0, 6);
      expect(right).toBeCloseTo(0, 6);
    }
  },
);

it("rejects a character that the roster does not have, by its id", () => {
  expect(() => describeCharacter("enemy", "sleepy_slime")).toThrow(
    /"sleepy_slime"/,
  );
  // A known character is no enemy just because it exists.
  expect(() => describeCharacter("enemy", "bristlecone")).toThrow(
    /"bristlecone"/,
  );
});

it("plays a saved critter as its species in its coat", () => {
  const { description, coat } = describePlayer({
    species: "bunny",
    colour: "grey",
  });

  expect(description.id).toBe("bunny");
  expect(coat).toEqual({ species: "bunny", coatId: "grey" });
});

it("plays a saved species without a model as the fox in its first coat", () => {
  const { description, coat } = describePlayer({
    species: "dragon",
    colour: "pink",
  });

  expect(description).toBe(FOX);
  expect(coatOf(coat.species, coat.coatId).id).toBe("orange");
});
