import {
  BufferAttribute,
  Group,
  MathUtils,
  type Object3D,
  type Texture,
} from "three";
import { restPose } from "../../rules/anim/pose";
import type { Cloud, Particle } from "../../rules/combat/effects";
import { Rect, Vec } from "../../rules/geom/geom";
import { heightUnder } from "../../rules/entity/body";
import { toWorld } from "../../rules/world/space";
import type { GameMap } from "../../rules/world/tilemap";
import { disposeObject3D } from "../dispose";
import { CAMERA_PITCH_DEGREES } from "../followCamera";
import {
  uprightStretch,
  WHOLE_IMAGE,
  writeGroundQuad,
  writeUprightQuad,
} from "../sprites/spriteGeometry";
import { createSpriteMesh, EFFECT_DEPTH_PULL } from "../sprites/spriteMesh";

/**
 * How high above the ground the effects are, in world units: the middle of a
 * body. On the floor plan the rules have that middle just as far up from the
 * feet.
 */
const BODY_MIDDLE = 0.5;

/** How wide and high each picture is drawn, in world pixels. */
const SWOOSH_SIZE = 32;
const SHOT_SIZE = 16;
const CLOUD_SIZE = 24;
const PARTICLE_SIZES: Readonly<Record<Particle["kind"], number>> = {
  dot: 5,
  sparkle: 6,
  flower: 10,
  heart: 8,
};
/** As large as the box that a spore hurts with. */
const SPORE_SIZE = 10;

/** How far along the swing the middle of its arc is, in world units. */
const SWOOSH_REACH = 0.5;

/** How opaque the arc is at the start of a swing. It is gone by the end. */
const SWOOSH_ALPHA = 0.7;

/**
 * How many of each picture can show at once. That is enough for four poofs, with
 * the sparks of ten hits, and for the spores of four mushrooms.
 */
const POOL = { sparks: 64, clouds: 4, flowers: 16, hearts: 24, spores: 16 };

const STRETCH = uprightStretch(MathUtils.degToRad(CAMERA_PITCH_DEGREES));

/** What the effects of a fight show at one moment, with places on the floor plan. */
export interface EffectFrame {
  /** The swing under way, if any, along the unit vector dir. */
  readonly swing?: {
    readonly origin: Vec;
    readonly dir: Vec;
    /** How far it has got, from 0 to 1. */
    readonly progress: number;
  };
  readonly particles: readonly Particle[];
  readonly clouds: readonly Cloud[];
  /** The middle of every spore. */
  readonly spores: readonly Vec[];
  /** The middle of every sparkle in flight. */
  readonly shots: readonly Vec[];
}

/** The flat pictures of the effects of a fight. */
export interface EffectLayer {
  /** What to add to the scene. */
  readonly object: Object3D;
  /**
   * Shows exactly what the frame has. Of a picture that it has more of than the
   * pool holds, the rest is left out: the newest particles first, and the
   * sparkles in flight last.
   */
  update(frame: EffectFrame): void;
  /** Frees what the layer holds on the GPU. The images can be drawn again. */
  dispose(): void;
}

/** One picture to show. */
interface Shown {
  readonly pos: Vec;
  /** How wide and high it is, in world pixels. */
  readonly size: number;
  readonly alpha: number;
}

/**
 * Creates the effect layer of a map, with its images from loadImage by their path
 * in the assets; rejects when it does. Without a ground, the map is flat. However
 * many effects show, each of the images costs at most one draw call.
 *
 * The pictures are made for the game's camera, which never turns.
 */
export async function createEffectLayer(
  loadImage: (path: string) => Promise<Texture>,
  ground: Pick<GameMap, "heightAt"> = { heightAt: () => 0 },
): Promise<EffectLayer> {
  const [swoosh, spark, cloud, flower, heart, spore] = await Promise.all(
    [
      "effects/swoosh_arc",
      "effects/hit_spark",
      "effects/poof_cloud",
      "effects/flower_burst",
      "emotes/heart",
      "effects/spore_cloud",
    ].map((name) => loadImage(`sprites/${name}.png`)),
  );

  /** The middle of a body whose middle on the floor plan is pos. */
  function middleAt(pos: Vec) {
    const feet = pos.add(new Vec(0, BODY_MIDDLE));
    return toWorld(feet, heightUnder(ground, feet) + BODY_MIDDLE);
  }

  const arc = createSwoosh(swoosh);
  // In the order in which they are drawn, the later ones over the earlier.
  const clouds = createPool(cloud, POOL.clouds, middleAt);
  const spores = createPool(spore, POOL.spores, middleAt);
  const flowers = createPool(flower, POOL.flowers, middleAt);
  const hearts = createPool(heart, POOL.hearts, middleAt);
  const sparks = createPool(spark, POOL.sparks, middleAt);
  const object = new Group();
  object.name = "effects";
  object.add(
    arc.mesh,
    ...[clouds, spores, flowers, hearts, sparks].map(({ mesh }) => mesh),
  );
  // Over the items on the ground.
  object.children.forEach((mesh) => (mesh.renderOrder = 1));

  return {
    object,
    update({ swing, particles, clouds: puffs, spores: flying, shots }) {
      const ofKind = (...kinds: Particle["kind"][]): Shown[] =>
        particles
          .filter(({ kind }) => kinds.includes(kind))
          .map(({ kind, pos, alpha }) => ({
            pos,
            alpha,
            size: PARTICLE_SIZES[kind],
          }));

      arc.mesh.visible = swing !== undefined;
      if (swing) {
        const { origin, dir, progress } = swing;
        const { x, y, z } = middleAt(origin);
        arc.mesh.position.set(
          x + dir.x * SWOOSH_REACH,
          y,
          z + dir.y * SWOOSH_REACH,
        );
        // The floor plan's y grows toward the viewer, so its angles run the
        // other way round than those about the upward axis.
        arc.mesh.rotation.y = -Math.atan2(dir.y, dir.x);
        arc.mesh.material.opacity = SWOOSH_ALPHA * (1 - progress);
      }
      clouds.show(puffs.map((puff) => ({ ...puff, size: CLOUD_SIZE })));
      spores.show(flying.map((pos) => ({ pos, size: SPORE_SIZE, alpha: 1 })));
      flowers.show(ofKind("flower"));
      hearts.show(ofKind("heart"));
      sparks.show([
        // First, because they must not be left out: they can hit.
        ...shots.map((pos) => ({ pos, size: SHOT_SIZE, alpha: 1 })),
        ...ofKind("dot", "sparkle"),
      ]);
    },
    dispose() {
      disposeObject3D(object);
    },
  };
}

/** The arc of a swing to the right, which lies level about its own middle. */
function createSwoosh(texture: Texture) {
  const { mesh, vertices, showQuads } = createSpriteMesh(
    1,
    texture,
    EFFECT_DEPTH_PULL,
  );
  const size = new Vec(SWOOSH_SIZE, SWOOSH_SIZE);
  writeGroundQuad(vertices, 0, size, WHOLE_IMAGE);
  showQuads(1);
  mesh.visible = false;
  return { mesh };
}

/**
 * Upright pictures of one image, at most size of them at once, all in one mesh.
 * middleAt says where in the world a place on the floor plan is.
 */
function createPool(
  texture: Texture,
  size: number,
  middleAt: (pos: Vec) => { x: number; y: number; z: number },
) {
  const { mesh, vertices, showQuads } = createSpriteMesh(
    size,
    texture,
    EFFECT_DEPTH_PULL,
  );
  mesh.visible = false;
  // A colour for each corner of the pictures, of which only the alpha is used:
  // the material has one opacity for them all.
  const colours = new BufferAttribute(
    new Float32Array(size * 4 * 4).fill(1),
    4,
  );
  mesh.geometry.setAttribute("color", colours);
  mesh.material.vertexColors = true;

  return {
    mesh,
    show(pictures: readonly Shown[]) {
      const count = Math.min(pictures.length, size);
      mesh.visible = count > 0;
      if (count === 0) {
        return;
      }
      for (let i = 0; i < count; i++) {
        const { pos, size: width, alpha } = pictures[i];
        writeUprightQuad(vertices, i, squareOf(width), WHOLE_IMAGE, {
          lift: 0,
          stretch: STRETCH,
        });
        const { x, y, z } = middleAt(pos);
        for (let corner = i * 4; corner < (i + 1) * 4; corner++) {
          vertices.positions[corner * 3] += x;
          vertices.positions[corner * 3 + 1] += y;
          vertices.positions[corner * 3 + 2] += z;
          colours.setW(corner, alpha);
        }
      }
      colours.needsUpdate = true;
      showQuads(count);
    },
  };
}

/** A square of this many world pixels about its middle. */
function squareOf(size: number) {
  const half = new Vec(size / 2, size / 2);
  const box = new Rect(half.scale(-1), half);
  return restPose({ name: "effect", image: "", box, pivot: new Vec(0, 0) });
}
