import {
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";

/** Sharper than this costs a tablet a lot of fill rate for little gain. */
const MAX_PIXEL_RATIO = 2;

export interface CubeScene {
  /** Fits the drawing to a canvas of this size, in CSS pixels. */
  resize(width: number, height: number, pixelRatio: number): void;
  /** Draws one frame with the cube turned to this angle, in radians. */
  draw(angle: number): void;
}

/** Builds a lit cube, seen from slightly above, that draws to the canvas. */
export function createCubeScene(canvas: HTMLCanvasElement): CubeScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true });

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
    resize(width, height, pixelRatio) {
      renderer.setPixelRatio(Math.min(pixelRatio, MAX_PIXEL_RATIO));
      // false: the page's CSS decides how large the canvas is shown.
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    draw(angle) {
      cube.rotation.y = angle;
      renderer.render(scene, camera);
    },
  };
}
