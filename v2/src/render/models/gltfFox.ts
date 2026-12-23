import { AnimationMixer, type Group } from "three";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { dir } from "../../rules/entity/facing";
import { disposeObject3D } from "../dispose";
import type { Renderer } from "../renderer";
import type { CharacterModelState } from "./characterModel";

export interface GltfFox {
  /** What to add to the scene. */
  readonly object: Group;
  /** Places the fox for the next frame and plays its animation on. */
  update(state: CharacterModelState): void;
  /** Frees what the fox holds on the GPU. */
  dispose(): void;
}

/**
 * Loads the fox made in Blender this many times, each with a geometry and a
 * texture of its own. The model must stand on y = 0 with its front towards
 * positive z, as the ones of `createCharacterModel` do. Rejects when the file or
 * one of its textures cannot be loaded.
 */
export async function loadGltfFoxes(
  url: string,
  count: number,
  renderer: Renderer,
): Promise<GltfFox[]> {
  // Without a transcoder path it fetches the transcoder from the three package,
  // whose files the dev server serves.
  const textureLoader = new KTX2Loader();
  renderer.detectTextureSupport(textureLoader);
  try {
    const loader = new GLTFLoader().setKTX2Loader(textureLoader);
    const models = await Promise.all(
      Array.from({ length: count }, () => loader.loadAsync(url)),
    );
    await Promise.all(models.map(checkTextures));
    return models.map(createGltfFox);
  } finally {
    // Stops its workers. The textures it made stay.
    textureLoader.dispose();
  }
}

/** GLTFLoader leaves out a texture that fails, and shows the model without it. */
async function checkTextures({ parser }: GLTF): Promise<void> {
  const textures = await parser.getDependencies("texture");
  if (textures.includes(null)) {
    throw new Error("a texture in the model could not be decoded");
  }
}

function createGltfFox({ scene, animations }: GLTF): GltfFox {
  const mixer = new AnimationMixer(scene);
  if (animations.length > 0) {
    mixer.clipAction(animations[0]).play();
  }
  return {
    object: scene,
    update({ position, facing, dtSeconds }) {
      const ahead = dir(facing);
      scene.position.set(position.x, position.y, position.z);
      scene.rotation.y = Math.atan2(ahead.x, ahead.y);
      mixer.update(dtSeconds);
    },
    dispose: () => disposeObject3D(scene),
  };
}
