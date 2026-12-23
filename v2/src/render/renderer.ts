import { type Camera, type Scene, WebGLRenderer } from "three";

export interface RendererOptions {
  /** The most pixels to draw per CSS pixel, also on a sharper screen. */
  maxPixelRatio: number;
}

/** Draws every scene of the game to one canvas. */
export interface Renderer {
  /** Fits the drawing to a canvas of this size, in CSS pixels. */
  resize(width: number, height: number, devicePixelRatio: number): void;
  /** Changes the pixel ratio cap and applies it at once. */
  setMaxPixelRatio(maxPixelRatio: number): void;
  /** Draws one frame of the scene as the camera sees it. */
  render(scene: Scene, camera: Camera): void;
  /**
   * Turns shadows on for scenes whose lights and shadow casters stand still.
   * The shadows are kept from frame to frame, so a scene has none until
   * `renderShadowsNextFrame` is called.
   */
  enableStaticShadows(): void;
  /**
   * Renders the shadows again, once, in the next frame. Call it after entering
   * a scene and after something in it that casts a shadow has changed.
   */
  renderShadowsNextFrame(): void;
  /**
   * Tells a loader of compressed textures, such as three.js's KTX2Loader, which
   * formats this GPU takes. Call it before the loader's first load.
   */
  detectTextureSupport(loader: {
    detectSupport(renderer: WebGLRenderer): unknown;
  }): void;
  /** What three.js counts: draw calls, triangles and what is on the GPU. */
  readonly info: WebGLRenderer["info"];
  /** Frees what the renderer itself holds on the GPU. */
  dispose(): void;
}

/**
 * Sets up drawing to the canvas. Call it once for each page and share the
 * result between scenes, because each renderer needs a WebGL context of its
 * own.
 */
export function createRenderer(
  canvas: HTMLCanvasElement,
  options: RendererOptions,
): Renderer {
  const webGL = new WebGLRenderer({ canvas, antialias: true });
  let maxPixelRatio = options.maxPixelRatio;
  let screenPixelRatio = 1;

  function applyPixelRatio() {
    webGL.setPixelRatio(Math.min(screenPixelRatio, maxPixelRatio));
  }

  function renderShadowsNextFrame() {
    webGL.shadowMap.needsUpdate = true;
  }

  return {
    resize(width, height, devicePixelRatio) {
      screenPixelRatio = devicePixelRatio;
      applyPixelRatio();
      // false: the page's CSS decides how large the canvas is shown.
      webGL.setSize(width, height, false);
    },
    setMaxPixelRatio(ratio) {
      maxPixelRatio = ratio;
      applyPixelRatio();
    },
    render(scene, camera) {
      webGL.render(scene, camera);
    },
    enableStaticShadows() {
      webGL.shadowMap.enabled = true;
      webGL.shadowMap.autoUpdate = false;
      // A lost context takes the kept shadows with it. three.js listens for its
      // return first, so everything is set up again by the time this runs.
      canvas.addEventListener("webglcontextrestored", renderShadowsNextFrame);
    },
    renderShadowsNextFrame,
    detectTextureSupport(loader) {
      loader.detectSupport(webGL);
    },
    // Read each time: three.js makes a new object when a lost context returns.
    get info() {
      return webGL.info;
    },
    dispose() {
      canvas.removeEventListener(
        "webglcontextrestored",
        renderShadowsNextFrame,
      );
      webGL.dispose();
    },
  };
}
