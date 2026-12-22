import {
  type BufferGeometry,
  Mesh,
  type MeshLambertMaterial,
  PerspectiveCamera,
  Texture,
} from "three";
import { describe, expect, it } from "vitest";
import { parseCharacter } from "../../rules/anim/character";
import { parseLayout } from "../../rules/anim/layout";
import { buildAtlas, type PixelImage } from "./atlas";
import {
  type CharacterSprite,
  type CharacterState,
  createCharacterSprite,
} from "./characterSprite";

const standing: CharacterState = {
  position: { x: 3, y: 0, z: 7 },
  facing: "down",
  walking: false,
  face: "default",
  lift: 0,
  dtSeconds: 0,
};

const body = { name: "body", x: -4, y: -8, w: 8, h: 8, pivotX: 0, pivotY: 0 };
const head = {
  name: "head",
  x: -6,
  y: -20,
  w: 12,
  h: 12,
  pivotX: 0,
  pivotY: -8,
};
/** In the side view the head is drawn 4 world pixels toward the right. */
const sideHead = { ...head, x: -2 };

/** A character that bobs 2 world pixels up halfway each 0.4 s of a walk. */
function spriteOf(down: object[], side: object[]): CharacterSprite {
  const image = "part.png";
  const view = (parts: object[]) => ({
    parts: parts.map((part) => ({ ...part, image })),
  });
  const layout = parseLayout({
    pxPerWorldPixel: 1,
    views: { down: view(down), side: view(side), up: view(down) },
  });
  const character = parseCharacter(layout, {
    sprite: "critters/test",
    animations: {
      idle: [],
      walk: [{ motion: "bob", size: 2, period: 0.4 }],
      swing: [],
      hurt: [],
      nap: [],
    },
  });
  const blank: PixelImage = {
    pixels: new Uint8ClampedArray(4),
    width: 1,
    height: 1,
  };
  const atlas = buildAtlas(layout, new Map([[image, blank]]));
  return createCharacterSprite(character, new Texture(), atlas);
}

const withHead = () => spriteOf([body, head], [body, sideHead]);

/** A camera that looks 60 degrees down, so sprites stand twice as high. */
function camera(): PerspectiveCamera {
  const looking = new PerspectiveCamera();
  looking.rotation.x = -Math.PI / 3;
  return looking;
}

type SpriteMesh = Mesh<BufferGeometry, MeshLambertMaterial>;

function meshesOf({ object }: CharacterSprite): SpriteMesh[] {
  return object.children.filter((child) => child instanceof Mesh);
}

function meshShowing(sprite: CharacterSprite, texture: Texture) {
  return meshesOf(sprite).find(({ material }) => material.map === texture);
}

/** The edges of the one quad that shows the texture, in world pixels. */
function quadShowing(sprite: CharacterSprite, texture: Texture) {
  const { geometry } = meshShowing(sprite, texture)!;
  const { position, uv } = geometry.attributes;
  expect(geometry.drawRange.count).toBe(6);
  // Rounded, and without a negative zero.
  const near = (value: number) => Math.round(value * 16 * 1e4) / 1e4 + 0;
  return {
    left: near(position.getX(0)),
    right: near(position.getX(3)),
    top: near(position.getY(0)),
    bottom: near(position.getY(3)),
    back: near(position.getZ(0)),
    front: near(position.getZ(3)),
    mirrored: uv.getX(0) > uv.getX(3),
  };
}

describe("a hat", () => {
  it("follows the head through a walk and mirrors with the side view", () => {
    const sprite = withHead();
    const hat = new Texture();
    sprite.setHat(hat);

    // 16 by 16 on a head whose middle is at 4 and whose top is 20 up: the hat
    // goes from 16 to 32 up.
    sprite.update({ ...standing, facing: "right" }, camera());
    expect(quadShowing(sprite, hat)).toMatchObject({
      left: -4,
      right: 12,
      top: 32 * 2,
      bottom: 16 * 2,
      mirrored: false,
    });

    // Halfway a step the head and the hat are 2 higher.
    sprite.update(
      { ...standing, facing: "left", walking: true, dtSeconds: 0.2 },
      camera(),
    );
    expect(quadShowing(sprite, hat)).toMatchObject({
      left: -12,
      right: 4,
      top: 34 * 2,
      bottom: 18 * 2,
      mirrored: true,
    });
  });

  it("does not show on a character without a head", () => {
    const sprite = spriteOf([body], [body]);
    sprite.setHat(new Texture());

    sprite.update(standing, camera());

    expect(meshesOf(sprite)).toHaveLength(1);
  });
});

describe("an emote", () => {
  it("sits centred 10 world pixels above the posed parts and rises with them", () => {
    const sprite = withHead();
    const emote = new Texture();
    sprite.setEmote(emote);

    // The head's top is 20 up, so the emote of 8 by 8 goes from 22 to 30 up.
    sprite.update({ ...standing, facing: "left" }, camera());
    const across = { left: -4, right: 4, mirrored: false };
    expect(quadShowing(sprite, emote)).toMatchObject({
      ...across,
      top: 30 * 2,
      bottom: 22 * 2,
    });

    sprite.update({ ...standing, lift: 6 }, camera());
    expect(quadShowing(sprite, emote)).toMatchObject({
      ...across,
      top: 36 * 2,
      bottom: 28 * 2,
    });
  });
});

describe("an effect", () => {
  // Standing upright, its lower half would be hidden below the ground.
  it("lies on the ground round the feet, as large on screen as it is drawn", () => {
    const sprite = withHead();
    const effect = new Texture();
    sprite.setEffect(effect, 24);

    sprite.update({ ...standing, lift: 6 }, camera());

    // Seen from 60 degrees up, a depth of 24 / sin(60°) = 27.7128 looks like 24.
    expect(quadShowing(sprite, effect)).toEqual({
      left: -12,
      right: 12,
      top: 0,
      bottom: 0,
      back: -13.8564,
      front: 13.8564,
      mirrored: false,
    });
  });
});

describe("attachments", () => {
  it("are gone once they are taken off", () => {
    const sprite = withHead();
    const [hat, emote, effect] = [new Texture(), new Texture(), new Texture()];
    sprite.setHat(hat);
    sprite.setEmote(emote);
    sprite.setEffect(effect, 16);
    sprite.update(standing, camera());
    expect(meshesOf(sprite)).toHaveLength(4);

    sprite.setHat(undefined);
    expect(meshShowing(sprite, hat)).toBeUndefined();
    sprite.setEmote(undefined);
    sprite.setEffect(undefined, 16);
    sprite.update(standing, camera());

    expect(meshesOf(sprite)).toHaveLength(1);
  });

  it("are drawn after the parts, whatever order they are put on in", () => {
    const sprite = withHead();
    const [hat, emote, effect] = [new Texture(), new Texture(), new Texture()];
    sprite.setEmote(emote);
    sprite.update({ ...standing, lift: 6 }, camera());
    sprite.setEffect(effect, 24);
    sprite.setHat(hat);
    sprite.update({ ...standing, lift: 6 }, camera());

    // three.js draws see-through meshes from the farthest middle to the nearest,
    // and equally far ones by their ids.
    const meshes = meshesOf(sprite);
    const middles = meshes.map((mesh) => {
      mesh.updateWorldMatrix(true, false);
      return mesh.geometry
        .boundingSphere!.center.clone()
        .applyMatrix4(mesh.matrixWorld)
        .toArray();
    });
    expect(middles).toEqual(meshes.map(() => [3, 0, 7]));
    const drawn = meshes.toSorted((a, b) => a.id - b.id).slice(1);
    expect(drawn.map(({ material }) => material.map)).toEqual([
      hat,
      effect,
      emote,
    ]);
  });
});
