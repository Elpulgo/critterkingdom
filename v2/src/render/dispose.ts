import {
  type Material,
  type Mesh,
  type Object3D,
  ShaderMaterial,
  Texture,
} from "three";

/**
 * Frees what root and everything below it hold on the GPU: each geometry, each
 * material and each texture on a material, once, however many meshes share it.
 * Call it when leaving a scene, after the last time it is drawn. Anything that
 * is drawn again later, such as a texture from the asset loader's cache, is
 * uploaded again by three.js.
 */
export function disposeObject3D(root: Object3D): void {
  const resources = new Set<{ dispose(): void }>();
  root.traverse((object) => {
    // Lines, points and sprites hold these too; groups and lights do not.
    const { geometry, material } = object as Partial<Mesh>;
    if (geometry) {
      resources.add(geometry);
    }
    for (const each of [material ?? []].flat()) {
      resources.add(each);
      texturesOf(each).forEach((texture) => resources.add(texture));
    }
  });
  resources.forEach((resource) => resource.dispose());
}

/** The textures of a material: its maps, and those a shader gets by name. */
function texturesOf(material: Material): Texture[] {
  const uniforms =
    material instanceof ShaderMaterial
      ? Object.values(material.uniforms).flatMap(({ value }) => value)
      : [];
  return [...Object.values(material), ...uniforms].filter(
    (value) => value instanceof Texture,
  );
}
