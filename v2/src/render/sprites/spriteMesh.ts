import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  FrontSide,
  Mesh,
  MeshLambertMaterial,
  Sphere,
  type Texture,
  Vector3,
} from "three";
import { createSpriteVertices, type SpriteVertices } from "./spriteGeometry";

/**
 * How much nearer the camera a sprite counts as when it is tested against the
 * props and the ground, as a share of its distance. Without it the ground would
 * flicker through the shadow and cut off the feet, which are drawn a little
 * below the ground plane. This is enough for feet 2 world pixels below it.
 */
const DEPTH_PULL = 0.025;

/** Quads of one texture that are rewritten for each frame. */
export interface SpriteMesh {
  readonly mesh: Mesh<BufferGeometry, MeshLambertMaterial>;
  /** Where to write the quads, in world units from the character's feet. */
  readonly vertices: SpriteVertices;
  /** Draws the first quads as they are written now. */
  showQuads(count: number): void;
  /** Frees the geometry and the material, but not the texture. */
  dispose(): void;
}

/**
 * Creates a mesh with room for a number of quads, of which none are drawn yet.
 * A mesh created without a texture needs one before it is first drawn.
 *
 * All meshes of one character must stand at its feet, without a place or a turn
 * of their own: three.js then finds them equally far from the camera and draws
 * them in the order they were created, with no other character in between.
 */
export function createSpriteMesh(
  quads: number,
  texture: Texture | null = null,
): SpriteMesh {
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
  // three.js sorts by the middle of this sphere, which is always the feet, and
  // leaves out what lies outside the screen.
  const bounds = new Sphere(new Vector3(), 0);
  geometry.boundingSphere = bounds;
  const material = createMaterial(texture);

  return {
    mesh: new Mesh(geometry, material),
    vertices,
    showQuads(count) {
      written.forEach((attribute) => {
        attribute.needsUpdate = true;
      });
      geometry.setDrawRange(0, count * 6);
      bounds.radius = farthest(vertices.positions.subarray(0, count * 4 * 3));
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

/** How far the farthest of the places is from the feet. */
function farthest(positions: Float32Array): number {
  let squared = 0;
  for (let i = 0; i < positions.length; i += 3) {
    squared = Math.max(
      squared,
      positions[i] ** 2 + positions[i + 1] ** 2 + positions[i + 2] ** 2,
    );
  }
  return Math.sqrt(squared);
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
function createMaterial(texture: Texture | null): MeshLambertMaterial {
  const material = new MeshLambertMaterial({
    map: texture,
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
