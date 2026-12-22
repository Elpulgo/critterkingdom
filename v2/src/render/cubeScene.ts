import {
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
} from "three";
import { disposeObject3D } from "./dispose";
import type { Renderer } from "./renderer";

export interface CubeScene {
  /** Fits the camera to a canvas of this size, so the cube is not stretched. */
  resize(width: number, height: number): void;
  /** Draws one frame with the cube turned to this angle, in radians. */
  draw(renderer: Renderer, angle: number): void;
  /** Frees what the scene holds on the GPU. Call it when leaving the scene. */
  dispose(): void;
}

/** Builds a lit cube, seen from slightly above. */
export function createCubeScene(): CubeScene {
  const cube = new Mesh(
    new BoxGeometry(1, 1, 1),
    new MeshStandardMaterial({ color: 0xf2a65a }),
  );

  // The sun stands to one side, so each face of the cube gets its own shade.
  const sun = new DirectionalLight(0xffffff, 3);
  sun.position.set(2, 4, 3);

  const scene = new Scene();
  scene.background = new Color(0x9fd3e8);
  scene.add(cube, sun, new AmbientLight(0xffffff, 1));

  const camera = new PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 2, 4);
  camera.lookAt(cube.position);

  return {
    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    draw(renderer, angle) {
      cube.rotation.y = angle;
      renderer.render(scene, camera);
    },
    dispose() {
      disposeObject3D(scene);
    },
  };
}
