import {
  Box3,
  Mesh,
  MeshLambertMaterial,
  Scene,
  Texture,
  Vector3,
} from "three";
import { expect, it } from "vitest";
import { createWildModels, type WildModelState } from "./wildModels";

function critter(state: Partial<WildModelState>): WildModelState {
  return {
    id: 1,
    speciesId: "frog",
    rare: false,
    position: { x: 0, y: 0, z: 0 },
    facing: "down",
    hopHeight: 0,
    hopping: false,
    cheered: false,
    ...state,
  };
}

const pictures = { sparkle: new Texture(), heart: new Texture() };

const frog = critter({ id: 1, speciesId: "frog" });
const bird = critter({ id: 2, speciesId: "bird" });
const otherFrog = critter({ id: 3, speciesId: "frog" });

function meshesIn(scene: Scene): Mesh[] {
  const meshes: Mesh[] = [];
  scene.traverse((object) => {
    if (object instanceof Mesh) {
      meshes.push(object);
    }
  });
  return meshes;
}

/** The species of the models in the scene; a model's mesh is named after it. */
function speciesIn(scene: Scene): string[] {
  return meshesIn(scene).map(({ name }) => name);
}

/** The list grows by the species of a model whenever one in the scene is freed. */
function watchFreed(scene: Scene): string[] {
  const freed: string[] = [];
  for (const { name, geometry } of meshesIn(scene)) {
    geometry.addEventListener("dispose", () => freed.push(name));
  }
  return freed;
}

function shows({ material }: Mesh, picture: Texture): boolean {
  return material instanceof MeshLambertMaterial && material.map === picture;
}

it("a wild critter has a model on the map from when it appears until it is gone, and then the model is freed", () => {
  const scene = new Scene();
  const models = createWildModels(scene, pictures);

  models.update([frog, bird], 0);
  models.update([frog, bird, otherFrog], 0);
  expect(speciesIn(scene)).toEqual(["frog", "bird", "frog"]);

  const freed = watchFreed(scene);
  models.update([frog, otherFrog], 0);
  expect(speciesIn(scene)).toEqual(["frog", "frog"]);
  expect(freed).toEqual(["bird"]);

  // The player leaves the map.
  models.dispose();
  expect(speciesIn(scene)).toEqual([]);
  expect(freed).toEqual(["bird", "frog", "frog"]);
});

it("only a rare critter sparkles, on the ground below it while it hops", () => {
  const scene = new Scene();
  const models = createWildModels(scene, pictures);
  const heightsOf = (mesh: Mesh) => {
    mesh.updateWorldMatrix(true, true);
    const { min, max } = new Box3().setFromObject(mesh, true);
    return [min.y, max.y];
  };
  const find = (sparkles: boolean) =>
    meshesIn(scene).filter(
      (mesh) => shows(mesh, pictures.sparkle) === sparkles,
    );
  const position = { x: 3, y: 0.5, z: 2 };
  const rare = critter({ id: 2, speciesId: "dragonfly", rare: true, position });

  models.update([frog, rare], 0);
  const [, dragonfly] = find(false);
  const [, top] = heightsOf(dragonfly);
  models.update([frog, { ...rare, hopHeight: 0.375 }], 0);

  expect(heightsOf(dragonfly)[1] - top).toBeCloseTo(0.375, 5);
  expect(find(true).map(heightsOf)).toEqual([[0.5, 0.5]]);
});

it("a heart shows over a critter only while it is cheered", () => {
  const scene = new Scene();
  const models = createWildModels(scene, pictures);
  /** Where the hearts are; the critters stand 5 units apart. */
  const hearts = () =>
    meshesIn(scene)
      .filter((mesh) => shows(mesh, pictures.heart))
      .map((mesh) => mesh.getWorldPosition(new Vector3()).x);
  const near = critter({ id: 1, position: { x: 2, y: 0, z: 0 } });
  const far = critter({ id: 2, position: { x: 7, y: 0, z: 0 } });

  models.update([near, far], 0);
  expect(hearts()).toEqual([]);
  models.update([near, { ...far, cheered: true }], 0);
  expect(hearts()).toEqual([7]);
  models.update([near, far], 0);
  expect(hearts()).toEqual([]);
});
