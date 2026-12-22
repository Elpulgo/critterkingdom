import {
  BufferAttribute,
  BufferGeometry,
  type Camera,
  DynamicDrawUsage,
  Euler,
  FrontSide,
  Group,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  Quaternion,
  type Texture,
} from "three";
import { type ActionName, Animator } from "../../rules/anim/animator";
import type { Character } from "../../rules/anim/character";
import type { Face } from "../../rules/anim/face";
import { type Facing, viewFrom } from "../../rules/entity/facing";
import type { WorldPoint } from "../../rules/world/space";
import type { Atlas } from "./atlas";
import {
  createSpriteVertices,
  uprightStretch,
  writeSpriteVertices,
} from "./spriteGeometry";

/** How wide v1 draws the shadow under a critter, in world pixels. */
const CRITTER_SHADOW_WIDTH = 10;

/**
 * How much nearer the camera a sprite counts as when it is tested against the
 * props and the ground, as a share of its distance. Without it the ground would
 * flicker through the shadow and cut off the feet, which are drawn a little
 * below the ground plane. This is enough for feet 2 world pixels below it.
 */
const DEPTH_PULL = 0.025;

/** What a character does and shows at one moment. */
export interface CharacterState {
  /** Where the feet are, or the ground below them when the parts are lifted. */
  readonly position: WorldPoint;
  readonly facing: Facing;
  readonly walking: boolean;
  /** What plays on top of idle and walk, and how many seconds into it. */
  readonly action?: { readonly name: ActionName; readonly seconds: number };
  readonly face: Face;
  /** How high the parts are above the ground, in world pixels. */
  readonly lift: number;
  /** How far the animations advance; 0 for a frame without a new tick. */
  readonly dtSeconds: number;
}

export interface CharacterSpriteOptions {
  /** In world pixels; a critter's if left out. */
  readonly shadowWidth?: number;
}

export interface CharacterSprite {
  /** What to add to the scene. */
  readonly object: Object3D;
  /** Poses the character for the next frame, as the camera sees it. */
  update(state: CharacterState, camera: Camera): void;
  /** Frees what the sprite holds on the GPU, its atlas texture included. */
  dispose(): void;
}

/**
 * Creates a character that stands upright in the 3D world and turns to the
 * camera. All its parts and its shadow are one mesh, so it costs one draw call.
 * It shows nothing before its first update. The texture holds the atlas's
 * pixels, with the bottom row first.
 */
export function createCharacterSprite(
  character: Character,
  atlasTexture: Texture,
  atlas: Atlas,
  { shadowWidth = CRITTER_SHADOW_WIDTH }: CharacterSpriteOptions = {},
): CharacterSprite {
  const animator = new Animator(character);
  const views = [...character.layout.views.values()];
  const mostParts = Math.max(...views.map(({ parts }) => parts.length));
  const { vertices, geometry, showQuads } = createGeometry(mostParts + 1);
  const material = createMaterial(atlasTexture);
  const object = new Group();
  object.add(new Mesh(geometry, material));

  return {
    object,
    update(state, camera) {
      const { position, facing, walking, action, face, lift } = state;
      animator.update(state.dtSeconds, walking);
      animator.setAction(action?.name, action?.seconds ?? 0);

      const { yaw, pitch } = anglesOf(camera);
      object.position.set(position.x, position.y, position.z);
      object.rotation.y = yaw;
      const { name, mirrored } = viewFrom(facing, yaw);
      showQuads(
        writeSpriteVertices(vertices, animator.pose(name), atlas, {
          mirrored,
          face,
          lift,
          stretch: uprightStretch(pitch),
          shadowWidth,
        }),
      );
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      atlasTexture.dispose();
    },
  };
}

/** Room for a number of quads, of which none are drawn yet. */
function createGeometry(quads: number) {
  const vertices = createSpriteVertices(quads);
  const written = [
    new BufferAttribute(vertices.positions, 3),
    new BufferAttribute(vertices.uvs, 2),
    new BufferAttribute(vertices.flash, 1),
  ];
  written.forEach((attribute) => attribute.setUsage(DynamicDrawUsage));
  const [positions, uvs, flash] = written;
  // Normals that point up make the light fall on a sprite as on flat ground.
  const normals = new Float32Array(vertices.positions.length);
  for (let y = 1; y < normals.length; y += 3) {
    normals[y] = 1;
  }

  const geometry = new BufferGeometry()
    .setAttribute("position", positions)
    .setAttribute("uv", uvs)
    .setAttribute("flash", flash)
    .setAttribute("normal", new BufferAttribute(normals, 3))
    .setIndex(quadIndices(quads));
  geometry.setDrawRange(0, 0);
  return {
    vertices,
    geometry,
    /** Draws the first quads as they are written now. */
    showQuads(count: number) {
      written.forEach((attribute) => {
        attribute.needsUpdate = true;
      });
      geometry.setDrawRange(0, count * 6);
      // three.js leaves out what is off screen, and measures it only once.
      geometry.computeBoundingSphere();
    },
  };
}

/** Two triangles for each quad, as PlaneGeometry has them. */
function quadIndices(quads: number): number[] {
  return Array.from({ length: quads }, (_, quad) =>
    [0, 2, 1, 2, 3, 1].map((corner) => quad * 4 + corner),
  ).flat();
}

/**
 * Lit and fogged like the ground. It is tested against the depth of the props
 * but writes none itself, so its soft edges blend with whatever is behind.
 */
function createMaterial(atlasTexture: Texture): MeshLambertMaterial {
  const material = new MeshLambertMaterial({
    map: atlasTexture,
    side: FrontSide,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    fog: true,
  });
  // three.js shares one program between all materials with this same function.
  material.onBeforeCompile = addFlashAndDepthPull;
  return material;
}

function addFlashAndDepthPull(shader: {
  vertexShader: string;
  fragmentShader: string;
}): void {
  shader.vertexShader = insertAfter(
    insertAfter(
      shader.vertexShader,
      "#include <common>",
      "attribute float flash;\nvarying float vFlash;",
    ),
    "#include <project_vertex>",
    // Moving a point straight toward the camera leaves its place on the screen.
    `vFlash = flash;
    gl_Position = projectionMatrix *
      vec4( mvPosition.xyz * ${1 - DEPTH_PULL}, 1.0 );`,
  );
  shader.fragmentShader = insertAfter(
    insertAfter(
      shader.fragmentShader,
      "#include <common>",
      "varying float vFlash;",
    ),
    "#include <map_fragment>",
    "diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 1.0 ), vFlash );",
  );
}

/** Throws when the line is missing, as it could be in another three.js. */
function insertAfter(shader: string, line: string, added: string): string {
  if (!shader.includes(line)) {
    throw new Error(`three.js's Lambert shader has no ${line}`);
  }
  return shader.replace(line, `${line}\n${added}`);
}

const cameraTurn = new Quaternion();
const cameraAngles = new Euler();

/**
 * How far the camera is turned about the vertical axis, counterclockwise seen
 * from above, and how far it looks up (or down, when negative), in radians.
 */
function anglesOf(camera: Camera): { yaw: number; pitch: number } {
  camera.getWorldQuaternion(cameraTurn);
  const { x, y } = cameraAngles.setFromQuaternion(cameraTurn, "YXZ");
  return { yaw: y, pitch: x };
}
