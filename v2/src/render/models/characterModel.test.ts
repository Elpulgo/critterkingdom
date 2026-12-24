import { readFileSync } from "node:fs";
import { Box3, Color, Mesh, type Object3D, Texture, Vector3 } from "three";
import { expect, it } from "vitest";
import { PALETTE } from "../palette";
import { PLAYABLE_CRITTER_TRIANGLE_BUDGET } from "./budgets";
import {
  type CharacterModel,
  type CharacterState,
  createCharacterModel,
} from "./characterModel";
import { SULKY_SLIME } from "./enemies";
import { ball, piece } from "./kit";
import { FOX } from "./playable";

const foxRig: unknown = JSON.parse(
  readFileSync(
    new URL("../../../../assets/data/rigs/fox.json", import.meta.url),
    "utf8",
  ),
);

const standing: CharacterState = {
  position: { x: 0, y: 0, z: 0 },
  facing: "down",
  walking: false,
  face: "default",
  lift: 0,
  dtSeconds: 0,
};

/** The fox as the game has it, with the motions of its shipped rig. */
function createFox(): CharacterModel {
  return createCharacterModel(FOX, { rig: foxRig });
}

/** The heights that the vertices of a bone lie between, in world units. */
function extentOf({ mesh }: CharacterModel, boneName: string) {
  mesh.updateMatrixWorld(true);
  const bone = mesh.skeleton.bones.findIndex(({ name }) => name === boneName);
  const { skinIndex } = mesh.geometry.attributes;
  const point = new Vector3();
  let [bottom, top] = [Infinity, -Infinity];
  for (let vertex = 0; vertex < skinIndex.count; vertex++) {
    if (skinIndex.getX(vertex) === bone) {
      const { y } = mesh.getVertexPosition(vertex, point);
      bottom = Math.min(bottom, y);
      top = Math.max(top, y);
    }
  }
  return { bottom, top, size: top - bottom };
}

/** The middle of the vertices of a bone in the world. */
function boneCenter(
  { object, mesh }: CharacterModel,
  boneName: string,
): Vector3 {
  object.updateMatrixWorld(true);
  const bone = mesh.skeleton.bones.findIndex(({ name }) => name === boneName);
  const { skinIndex } = mesh.geometry.attributes;
  const box = new Box3();
  for (let vertex = 0; vertex < skinIndex.count; vertex++) {
    if (skinIndex.getX(vertex) === bone) {
      const point = mesh.getVertexPosition(vertex, new Vector3());
      box.expandByPoint(point.applyMatrix4(mesh.matrixWorld));
    }
  }
  return box.getCenter(new Vector3());
}

/** How high the lowest point of a foot is above the ground, in world units. */
function soleHeight(model: CharacterModel, foot: string): number {
  return extentOf(model, foot).bottom;
}

/** How far a bone leans to the viewer's right, in degrees. */
function leanOf({ mesh }: CharacterModel, boneName: string): number {
  mesh.updateMatrixWorld(true);
  const bone = mesh.skeleton.bones.find(({ name }) => name === boneName)!;
  const up = new Vector3(0, 1, 0).transformDirection(bone.matrixWorld);
  return (Math.atan2(up.x, up.y) * 180) / Math.PI;
}

it("paints the fox in palette colours only", () => {
  const { color } = createFox().mesh.geometry.attributes;
  const used = new Set<number>();
  for (let vertex = 0; vertex < color.count; vertex++) {
    used.add(new Color().fromBufferAttribute(color, vertex).getHex());
  }

  const palette: number[] = Object.values(PALETTE);
  expect([...used].filter((hex) => !palette.includes(hex))).toEqual([]);
});

it("draws the fox and its shadow in one call, within the triangle budget", () => {
  const { mesh } = createFox();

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
  const fox = createFox();
  fox.update({ ...standing, walking: true, dtSeconds: 0.075 });

  // Every tenth of a second of one whole breath.
  for (let tick = 0; tick < 24; tick++) {
    fox.update({ ...standing, dtSeconds: 0.1 });
    expect(soleHeight(fox, "foot_left")).toBeCloseTo(0, 6);
    expect(soleHeight(fox, "foot_right")).toBeCloseTo(0, 6);
  }
});

it("lifts the feet of a walking fox in turn, never both at once", () => {
  const fox = createFox();
  // One whole step, after which the walk has fully taken over from standing.
  fox.update({ ...standing, walking: true, dtSeconds: 0.3 });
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
  const { mesh, dispose } = createFox();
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

it("shuts the fox's eyes for the last 0.15 s of each 4 s of standing", () => {
  const fox = createFox();
  const openSize = extentOf(fox, "eyes").size;
  let now = 0;
  const eyesAt = (seconds: number) => {
    fox.update({ ...standing, dtSeconds: seconds - now });
    now = seconds;
    const share = extentOf(fox, "eyes").size / openSize;
    // Shut eyes are a tenth as high, but the head's tilt shows their depth too.
    return share < 0.25 ? "shut" : share > 0.999 ? "open" : share;
  };

  expect([1, 3.84].map(eyesAt)).toEqual(["open", "open"]);
  expect([3.86, 3.99].map(eyesAt)).toEqual(["shut", "shut"]);
  expect([4.01, 7.84].map(eyesAt)).toEqual(["open", "open"]);
  expect([7.86, 7.99].map(eyesAt)).toEqual(["shut", "shut"]);
});

it("leans body and head 10 degrees halfway a swing, and back by its end", () => {
  const fox = createFox();
  const swing = (seconds: number) =>
    fox.update({ ...standing, action: { name: "swing", seconds } });

  swing(0.125);
  expect(leanOf(fox, "body")).toBeCloseTo(10, 6);
  expect(leanOf(fox, "head")).toBeCloseTo(10, 6);

  swing(0.25);
  expect(leanOf(fox, "body")).toBeCloseTo(0, 6);
  expect(leanOf(fox, "head")).toBeCloseTo(0, 6);
});

it("flashes a hurt fox white in the first half of each 0.2 s", () => {
  const fox = createFox();
  const glowAt = (seconds: number) => {
    fox.update({ ...standing, action: { name: "hurt", seconds } });
    return fox.mesh.material.emissive.getHex();
  };

  expect([0.01, 0.09, 0.21].map(glowAt)).toEqual(Array(3).fill(PALETTE.white));
  expect([0.11, 0.19, 0.31].map(glowAt)).toEqual([0, 0, 0]);
  glowAt(0.01);
  fox.update(standing);
  expect(fox.mesh.material.emissive.getHex()).toBe(0);
});

it("whitens a character and its hat as far as asked, and back", () => {
  const fox = createFox();
  fox.setHat("leaf_crown");
  const hat = fox.mesh.getObjectByName("leaf_crown") as CharacterModel["mesh"];
  const glows = () =>
    [fox.mesh, hat].map(({ material }) => material.emissive.toArray());

  fox.update({ ...standing, whiteness: 0.5 });
  expect(glows()).toEqual([
    [0.5, 0.5, 0.5],
    [0.5, 0.5, 0.5],
  ]);

  fox.update(standing);
  expect(glows()).toEqual([
    [0, 0, 0],
    [0, 0, 0],
  ]);
});

it("squashes a character about its feet, and lifts it as high as an unsquashed one", () => {
  const fox = createFox();
  /** The lowest and the highest point in the world, without the shadow. */
  const heights = () => ({
    sole: fox.mesh.localToWorld(new Vector3(0, soleHeight(fox, "foot_left"), 0))
      .y,
    ears: fox.overhead().y,
  });
  fox.update(standing);
  const usual = heights();

  const scale = { width: 1.2, height: 0.5 };
  fox.update({ ...standing, scale });
  expect(heights().sole).toBeCloseTo(0, 6);
  // The point overhead is one world pixel, 1/16 of a unit, above the ears.
  expect(heights().ears - 1 / 16).toBeCloseTo((usual.ears - 1 / 16) / 2, 6);

  fox.update({ ...standing, scale, lift: 8 });
  expect(heights().sole).toBeCloseTo(0.5, 6);

  fox.update(standing);
  expect(heights().ears).toBeCloseTo(usual.ears, 6);
});

it("keeps the body of a napping fox 30 % lower, with its feet on the ground", () => {
  const fox = createFox();
  const awake = extentOf(fox, "body");

  for (const seconds of [0, 3]) {
    fox.update({ ...standing, action: { name: "nap", seconds } });

    const asleep = extentOf(fox, "body");
    expect(asleep.size / awake.size).toBeCloseTo(0.7, 6);
    expect(asleep.top).toBeLessThan(awake.top);
    expect(soleHeight(fox, "foot_left")).toBeCloseTo(0, 6);
    expect(soleHeight(fox, "foot_right")).toBeCloseTo(0, 6);
  }
});

it("shows the happy eyes on a happy face only, and flat eyes on a closed one", () => {
  const fox = createFox();
  const openSize = extentOf(fox, "eyes").size;
  const sizesOf = (face: CharacterState["face"]) => {
    fox.update({ ...standing, face });
    return {
      eyes: extentOf(fox, "eyes").size,
      happyEyes: extentOf(fox, "eyes_happy").size,
    };
  };

  const happy = sizesOf("happy");
  expect(happy.eyes).toBeCloseTo(0, 6);
  expect(happy.happyEyes).toBeGreaterThan(0.05);

  const closed = sizesOf("closed");
  expect(closed.eyes).toBeGreaterThan(0);
  expect(closed.eyes / openSize).toBeLessThan(0.25);
  expect(closed.happyEyes).toBeCloseTo(0, 6);

  const usual = sizesOf("default");
  expect(usual.eyes).toBeCloseTo(openSize, 6);
  expect(usual.happyEyes).toBeCloseTo(0, 6);
});

it("takes the furrowed brows and the pout off an enemy that is happy", () => {
  const slime = createCharacterModel(SULKY_SLIME);
  const shownOn = (face: CharacterState["face"]) => {
    slime.update({ ...standing, face });
    return ["brows", "mouth", "mouth_happy"].filter(
      (part) => extentOf(slime, part).size > 0.01,
    );
  };

  expect(shownOn("default")).toEqual(["brows", "mouth"]);
  expect(shownOn("happy")).toEqual(["mouth_happy"]);
  expect(shownOn("closed")).toEqual(["mouth"]);
});

it("rejects a rig that names a part the character has no bone for", () => {
  const wiggle = { motion: "wiggle", parts: ["wing_left"], size: 4, period: 1 };
  const rig = { animations: { idle: [wiggle], walk: [] } };

  expect(() => createCharacterModel(FOX, { rig })).toThrow('"wing_left"');
});

it("lifts what hangs on the head once, though the rig names it as well", () => {
  const fox = createFox();
  const parts = ["head", "muzzle", "nose", "eyes_happy"];
  const happy = { ...standing, face: "happy" } as const;
  fox.update(happy);
  const resting = parts.map((part) => extentOf(fox, part).top);

  // Halfway its 0.3 s the walk is at its highest: 1 world pixel, 1/16 of a unit.
  fox.update({ ...happy, walking: true, dtSeconds: 0.15 });

  parts.forEach((part, i) => {
    expect(extentOf(fox, part).top - resting[i]).toBeCloseTo(1 / 16, 6);
  });
});

it("points overhead just above the ears, also of a fox in the air", () => {
  const fox = createFox();
  const position = { x: 3, y: 0.5, z: 2 };
  fox.update({ ...standing, position });
  const { x, y, z } = fox.overhead();

  expect({ x, z }).toEqual({ x: 3, z: 2 });
  // One world pixel, 1/16 of a unit, above the tips.
  expect(y).toBeCloseTo(0.5 + extentOf(fox, "ear_left").top + 1 / 16, 6);

  fox.update({ ...standing, position, lift: 8 });
  expect(fox.overhead().y).toBeCloseTo(y + 0.5, 6);
  // The shadow stays on the ground, just high enough not to flicker.
  expect(extentOf(fox, "ground").top).toBeCloseTo(0.01, 6);
});

it("turns its face down the map for down, and to the right for right", () => {
  const fox = createFox();
  /** Which way the nose is from the feet, seen from above. */
  const noseWay = (facing: CharacterState["facing"]) => {
    fox.update({ ...standing, position: { x: 3, y: 0, z: 2 }, facing });
    const { x, z } = boneCenter(fox, "nose").sub(new Vector3(3, 0, 2));
    return { x, z };
  };

  const down = noseWay("down");
  expect(down.z).toBeGreaterThan(0.2);
  expect(down.x).toBeCloseTo(0, 6);

  const right = noseWay("right");
  expect(right.x).toBeGreaterThan(0.2);
  expect(right.z).toBeCloseTo(0, 6);
});

/** The names of the meshes under an object, which for a hat is its id. */
function meshNamesUnder(object: Object3D): string[] {
  const names: string[] = [];
  object.traverse((each) => {
    if (each instanceof Mesh) {
      names.push(each.name);
    }
  });
  return names;
}

/** The mesh that shows a texture. */
function meshShowing({ object }: CharacterModel, texture: Texture): Mesh {
  return object.children.find(
    (child): child is Mesh =>
      child instanceof Mesh &&
      (child as CharacterModel["mesh"]).material.map === texture,
  )!;
}

/** The space an object takes up in the world. */
function boxOf(object: Object3D): Box3 {
  object.updateWorldMatrix(true, true);
  return new Box3().setFromObject(object, true);
}

it("wears one hat at a time on its head, until it is taken off", () => {
  const fox = createFox();
  const head = fox.mesh.skeleton.bones.find(({ name }) => name === "head")!;

  fox.setHat("glow_hat");
  fox.setHat("leaf_crown");
  expect(meshNamesUnder(head)).toEqual(["leaf_crown"]);

  fox.setHat(undefined);
  expect(meshNamesUnder(head)).toEqual([]);
});

it("shows no hat on a character without a head", () => {
  const stone = createCharacterModel({
    id: "fox",
    bones: { body: { pivot: [0, 0, 0] } },
    pieces: () => [
      piece("body", ball(0, [0.5, 0.5, 0.5], [0, 0.5, 0]), PALETTE.coolGrey),
    ],
  });

  stone.setHat("leaf_crown");

  expect(meshNamesUnder(stone.object)).toEqual(["fox"]);
});

it("raises a hat with the head while the fox walks", () => {
  const fox = createFox();
  fox.setHat("leaf_crown");
  const hat = fox.mesh.getObjectByName("leaf_crown")!;
  fox.update(standing);
  const resting = boxOf(hat).max.y;
  // It sits on the head: above the eyes, and not in the air over the head.
  expect(boxOf(hat).min.y).toBeGreaterThan(extentOf(fox, "eyes").top);
  expect(boxOf(hat).min.y).toBeLessThan(extentOf(fox, "head").top);

  // Halfway its 0.3 s the walk is at its highest: 1 world pixel, 1/16 of a unit.
  fox.update({ ...standing, walking: true, dtSeconds: 0.15 });

  expect(boxOf(hat).max.y - resting).toBeCloseTo(1 / 16, 6);
});

it.each([
  { wearing: "no hat", hat: undefined },
  { wearing: "a hat higher than its ears", hat: "glow_hat" },
])("shows an emote 10 world pixels above a fox with $wearing", ({ hat }) => {
  const fox = createFox();
  const texture = new Texture();
  fox.setHat(hat);
  fox.setEmote(texture);
  const emote = meshShowing(fox, texture);

  for (const lift of [0, 8]) {
    fox.update({ ...standing, position: { x: 3, y: 0.5, z: 2 }, lift });

    const top = hat
      ? boxOf(fox.mesh.getObjectByName(hat)!).max.y
      : 0.5 + extentOf(fox, "ear_left").top;
    // To a camera that looks down by 50 degrees, what stands upright shows
    // cos 50 = 0.6428 as high as it is. The emote itself is 8 pixels high.
    const { min, max } = boxOf(emote);
    expect((max.y - top) * 0.6427876).toBeCloseTo(10 / 16, 5);
    expect((min.y - top) * 0.6427876).toBeCloseTo(2 / 16, 5);
  }

  fox.setEmote(undefined);
  expect(meshShowing(fox, texture)).toBeUndefined();
});

it("keeps an effect on the ground at the feet of a fox that is lifted", () => {
  const fox = createFox();
  const texture = new Texture();
  fox.setEffect(texture, 32);

  fox.update({ ...standing, position: { x: 3, y: 0.5, z: 2 }, lift: 8 });

  const { min, max } = boxOf(meshShowing(fox, texture));
  expect([min.y, max.y]).toEqual([0.5, 0.5]);
  // 32 world pixels are 2 units.
  expect([min.x, max.x]).toEqual([2, 4]);
  expect((min.z + max.z) / 2).toBeCloseTo(2, 6);

  fox.setEffect(undefined, 32);
  expect(meshShowing(fox, texture)).toBeUndefined();
});

it("turns a spinning fox over about its middle and leaves its shadow on the ground", () => {
  const fox = createFox();
  // The mesh is squashed, and the point it turns about must not be.
  const squashed = { ...standing, scale: { width: 1, height: 0.5 } };
  fox.update(squashed);
  const [head, ear, shadow] = ["head", "ear_left", "ground"].map((bone) =>
    boneCenter(fox, bone),
  );

  fox.update({ ...squashed, spin: { turn: Math.PI, height: 0.25 } });
  // As far below the point as they were above it, the ear still on the head.
  expect(boneCenter(fox, "head").y).toBeCloseTo(0.5 - head.y, 6);
  expect(boneCenter(fox, "ear_left").y).toBeCloseTo(0.5 - ear.y, 6);
  expect(boneCenter(fox, "ground")).toEqual(shadow);

  // A quarter turn clockwise takes the head to the viewer's right.
  fox.update({ ...squashed, spin: { turn: Math.PI / 2, height: 0.25 } });
  expect(boneCenter(fox, "head").x).toBeGreaterThan(0.2);
  expect(leanOf(fox, "head")).toBeCloseTo(90, 6);

  fox.update(squashed);
  expect(boneCenter(fox, "head")).toEqual(head);
});

it("frees its hat, emote and effect when left behind, but no shared texture", () => {
  const fox = createFox();
  const textures = [new Texture(), new Texture()];
  fox.setHat("leaf_crown");
  fox.setEmote(textures[0]);
  fox.setEffect(textures[1], 32);
  const meshes = [
    fox.mesh.getObjectByName("leaf_crown") as Mesh,
    ...textures.map((texture) => meshShowing(fox, texture)),
  ];
  const freed: unknown[] = [];
  const held = meshes.flatMap(({ geometry, material }) => [geometry, material]);
  for (const each of [...held, ...textures]) {
    (each as Texture).addEventListener("dispose", () => freed.push(each));
  }

  fox.dispose();

  expect(freed).toHaveLength(6);
  expect(new Set(freed)).toEqual(new Set(held));
});

/** The colours on a bone, as swatch names of the palette. */
function colorsOf({ mesh }: CharacterModel, boneName: string): string[] {
  const bone = mesh.skeleton.bones.findIndex(({ name }) => name === boneName);
  const { color, skinIndex } = mesh.geometry.attributes;
  const used = new Set<number>();
  for (let vertex = 0; vertex < color.count; vertex++) {
    if (skinIndex.getX(vertex) === bone) {
      used.add(new Color().fromBufferAttribute(color, vertex).getHex());
    }
  }
  return Object.entries(PALETTE)
    .filter(([, hex]) => used.has(hex))
    .map(([name]) => name)
    .sort();
}

it.each([
  {
    coat: "its first coat",
    coatId: undefined,
    fur: "foxOrange",
    feet: "rustRed",
  },
  { coat: "a grey coat", coatId: "grey", fur: "coolGrey", feet: "slateBlue" },
])(
  "gives the fox's fur and feet the colours of $coat, and nothing else",
  ({ coatId, fur, feet }) => {
    const coat = coatId === undefined ? undefined : { species: "fox", coatId };
    const fox = createCharacterModel(FOX, { coat });

    expect(colorsOf(fox, "head")).toEqual([fur]);
    expect(colorsOf(fox, "foot_left")).toEqual([feet]);
    expect(colorsOf(fox, "foot_right")).toEqual([feet]);
    // The belly, the tip of the tail, the inside of the ears and the face stay.
    expect(colorsOf(fox, "body")).toEqual([fur, "cream"].sort());
    expect(colorsOf(fox, "tail")).toEqual([fur, "cream"].sort());
    expect(colorsOf(fox, "ear_left")).toEqual([fur, "blossomPink"].sort());
    expect(colorsOf(fox, "ear_right")).toEqual([fur, "blossomPink"].sort());
    expect(colorsOf(fox, "muzzle")).toEqual(["cream"]);
    expect(colorsOf(fox, "nose")).toEqual(["cocoa"]);
    expect(colorsOf(fox, "eyes")).toEqual(["ink", "white"]);
  },
);
