import { readFileSync } from "node:fs";
import {
  type BufferAttribute,
  type BufferGeometry,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  PerspectiveCamera,
  Texture,
  Vector3,
} from "three";
import { describe, expect, it } from "vitest";
import { type Character, parseCharacter } from "../../rules/anim/character";
import { parseLayout } from "../../rules/anim/layout";
import { type Atlas, buildAtlas, type PixelImage } from "./atlas";
import { type CharacterState, createCharacterSprite } from "./characterSprite";

const fox = readFox();

const standing: CharacterState = {
  position: { x: 0, y: 0, z: 0 },
  facing: "down",
  walking: false,
  face: "default",
  lift: 0,
  dtSeconds: 0,
};

/** The shipped fox, with an atlas of blank images of its parts' sizes. */
function readFox(): { character: Character; atlas: Atlas } {
  const read = (path: string): unknown => {
    const file = new URL(`../../../../assets/${path}`, import.meta.url);
    return JSON.parse(readFileSync(file, "utf8"));
  };
  const layout = parseLayout(read("sprites/critters/fox/fox.json"));
  const parts = [...layout.views.values()].flatMap((view) => view.parts);
  const images = parts.map(({ image, box }): [string, PixelImage] => {
    const { x, y } = box.max.sub(box.min).scale(layout.pxPerWorldPixel);
    const pixels = new Uint8ClampedArray(x * y * 4);
    return [image, { pixels, width: x, height: y }];
  });
  return {
    character: parseCharacter(layout, read("data/rigs/fox.json")),
    atlas: buildAtlas(layout, new Map(images)),
  };
}

function foxSprite() {
  return createCharacterSprite(fox.character, new Texture(), fox.atlas);
}

/** A camera that looks 60 degrees down, so sprites stand twice as high. */
function cameraTurnedBy(yaw: number): PerspectiveCamera {
  const camera = new PerspectiveCamera();
  camera.rotation.set(-Math.PI / 3, yaw, 0, "YXZ");
  return camera;
}

function meshesOf(root: Object3D): Mesh<BufferGeometry>[] {
  const meshes: Mesh<BufferGeometry>[] = [];
  root.traverse((object) => {
    if (object instanceof Mesh) {
      meshes.push(object);
    }
  });
  return meshes;
}

/**
 * The edges of the drawn quad that shows the image, in world units from the
 * feet; undefined when no quad does.
 */
function edgesOf(root: Object3D, image: string) {
  const { geometry } = meshesOf(root)[0];
  const { position, uv } = geometry.attributes;
  const { min, max } = fox.atlas.rects.get(image)!;
  const middle = min.add(max).scale(0.5);
  for (let at = 0; at < (geometry.drawRange.count / 6) * 4; at += 4) {
    const u = (uv.getX(at) + uv.getX(at + 3)) / 2;
    const v = (uv.getY(at) + uv.getY(at + 3)) / 2;
    const isImage =
      Math.abs(u * fox.atlas.width - middle.x) < 0.01 &&
      Math.abs(v * fox.atlas.height - middle.y) < 0.01;
    if (isImage) {
      return {
        left: position.getX(at),
        right: position.getX(at + 3),
        top: position.getY(at),
        bottom: position.getY(at + 3),
      };
    }
  }
  return undefined;
}

describe("a character's sprite", () => {
  it("stands at its position and shows the side view mirrored when it faces left", () => {
    const { object, update } = foxSprite();

    update(
      { ...standing, position: { x: 3, y: 0.5, z: 7 }, facing: "left" },
      cameraTurnedBy(0),
    );

    const [mesh] = meshesOf(object);
    expect(mesh.getWorldPosition(new Vector3()).toArray()).toEqual([3, 0.5, 7]);
    // Facing right, the nose with its outline of half a world pixel goes from
    // (11.5, -16.25) to (14.5, -13.75).
    expect(edgesOf(object, "side_nose.png")).toEqual({
      left: -14.5 / 16,
      right: -11.5 / 16,
      top: expect.closeTo((16.25 / 16) * 2, 6),
      bottom: expect.closeTo((13.75 / 16) * 2, 6),
    });
  });

  it("has the point over its head just above its ears", () => {
    const { overhead, update } = foxSprite();

    update(
      { ...standing, position: { x: 3, y: 0.5, z: 7 }, lift: 4 },
      cameraTurnedBy(0),
    );

    // The tips of the ears are 27.5 world pixels above the feet, and the point
    // is 1 above them.
    expect(overhead()).toEqual({
      x: 3,
      y: expect.closeTo(0.5 + ((4 + 27.5 + 1) / 16) * 2, 9),
      z: 7,
    });
  });

  it("turns to a camera that looks along the map and shows it its front", () => {
    const { object, update } = foxSprite();

    // The camera stands to the right of the fox, which faces right.
    update({ ...standing, facing: "right" }, cameraTurnedBy(Math.PI / 2));

    const front = object.getWorldDirection(new Vector3());
    expect(front.x).toBeCloseTo(1, 9);
    expect(front.y).toBeCloseTo(0, 9);
    expect(edgesOf(object, "down_nose.png")).toBeDefined();
  });

  it("lifts a foot from one update to the next while it walks", () => {
    const { object, update } = foxSprite();
    const camera = cameraTurnedBy(0);
    const walking = { ...standing, walking: true };
    const footHeight = () => edgesOf(object, "down_foot_left.png")!.bottom;
    // One whole step of 0.3 seconds, so the foot is back on the ground.
    update({ ...walking, dtSeconds: 0.3 }, camera);
    const { position } = meshesOf(object)[0].geometry.attributes;
    const uploads = (position as BufferAttribute).version;
    const onGround = footHeight();

    update({ ...walking, dtSeconds: 0.075 }, camera);

    // A quarter of a step later the foot is at its highest, 1 world pixel up.
    expect(footHeight() - onGround).toBeCloseTo((1 / 16) * 2, 6);
    // three.js uploads the numbers again only when the version goes up.
    expect((position as BufferAttribute).version).toBeGreaterThan(uploads);
  });

  it("closes an idle fox's eyes at the end of each blink period", () => {
    const { object, update } = foxSprite();
    const camera = cameraTurnedBy(0);
    const eyeHeight = () => {
      const { top, bottom } = edgesOf(object, "down_eyes.png")!;
      return top - bottom;
    };

    // The eyes are 3.5 world pixels high, 4.5 with their outline. They blink for
    // the last 0.15 seconds of every 4.
    update({ ...standing, dtSeconds: 3.8 }, camera);
    expect(eyeHeight()).toBeCloseTo((4.5 / 16) * 2, 6);
    update({ ...standing, dtSeconds: 0.1 }, camera);
    expect(eyeHeight()).toBeCloseTo((0.45 / 16) * 2, 6);
  });

  it("is one mesh, lit like flat ground, that casts no shadow and writes no depth", () => {
    const { object, update } = foxSprite();
    update(standing, cameraTurnedBy(0));

    const meshes = meshesOf(object);
    expect(meshes).toHaveLength(1);
    const [{ geometry, material, castShadow }] = meshes;
    expect(castShadow).toBe(false);
    expect(material).toBeInstanceOf(MeshLambertMaterial);
    expect(material).toMatchObject({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      fog: true,
    });
    const { normal } = geometry.attributes;
    for (let i = 0; i < normal.count; i++) {
      expect([normal.getX(i), normal.getY(i), normal.getZ(i)]).toEqual([
        0, 1, 0,
      ]);
    }
  });
});
