import { createBrowserLoader } from "../assets/browserLoader";
import { createFollowCamera } from "../render/followCamera";
import { createRenderer, type Renderer } from "../render/renderer";
import { createMapScene } from "../render/world/mapScene";
import { Vec } from "../rules/geom/geom";
import { TICKS_PER_SECOND } from "../rules/tick";
import { toWorld } from "../rules/world/space";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import { createDebugOverlay } from "../ui/debugOverlay";
import { createFrameMeter } from "./frameMeter";
import { createGameLoop } from "./gameLoop";
import { createPauseController } from "./pause";
import { readMapName, readSettings } from "./settings";

const TICK_SECONDS = 1 / TICKS_PER_SECOND;

try {
  showMap(await loadMap(readMapName(window.location.search)));
} catch (error) {
  console.error(error);
  showError(error);
}

async function loadMap(name: string): Promise<GameMap> {
  const loader = await createBrowserLoader();
  const { map } = await loader.loadMap(name);
  return parseMap(map);
}

function showError(error: unknown) {
  const message = document.createElement("p");
  message.setAttribute("role", "alert");
  message.textContent = error instanceof Error ? error.message : String(error);
  document.body.append(message);
}

/** Puts the map on the page and starts the game loop. */
function showMap(map: GameMap) {
  const settings = readSettings(window.location.search);
  const { scene, unknown } = createMapScene(map);
  if (unknown.length > 0) {
    console.warn(`Props without a model are not shown: ${unknown.join(", ")}`);
  }

  const canvas = document.createElement("canvas");
  document.body.append(canvas);
  const renderer = createRenderer(canvas, {
    maxPixelRatio: settings.maxPixelRatio,
  });
  renderer.enableStaticShadows();
  renderer.renderShadowsNextFrame();

  const followCamera = createFollowCamera(map);
  function fitToWindow() {
    const { innerWidth, innerHeight, devicePixelRatio } = window;
    renderer.resize(innerWidth, innerHeight, devicePixelRatio);
    followCamera.resize(innerWidth, innerHeight);
  }
  fitToWindow();

  // Nobody walks around yet, so the camera looks at where the critter arrives.
  const middle = new Vec(map.cols / 2, map.rows / 2);
  followCamera.setTarget(toWorld(map.defaultSpawn() ?? middle));
  followCamera.snap();

  const updateDebugOverlay = settings.debug
    ? showDebugOverlay(renderer)
    : undefined;

  let drawnAlpha = 0;
  function draw() {
    followCamera.apply(drawnAlpha);
    renderer.render(scene, followCamera.camera);
  }

  const gameLoop = createGameLoop({
    stepSeconds: TICK_SECONDS,
    // A longer frame slows the game down instead of making it catch up.
    maxFrameSeconds: 0.1,
    update() {
      followCamera.update(TICK_SECONDS);
    },
    render(alpha) {
      drawnAlpha = alpha;
      draw();
      updateDebugOverlay?.();
    },
    requestFrame: requestAnimationFrame,
    cancelFrame: cancelAnimationFrame,
  });

  window.addEventListener("resize", () => {
    fitToWindow();
    // Resizing wipes the canvas, and a paused loop does not draw it again. This
    // matters for a page that is visible without the focus, as in a split
    // screen.
    if (!gameLoop.running && !document.hidden) {
      draw();
    }
  });

  // Starts the loop too, unless the page is opened in a tab in the background.
  createPauseController({
    page: { document, window },
    isHidden: () => document.hidden,
    targets: [{ pause: () => gameLoop.stop(), resume: () => gameLoop.start() }],
  });
}

/** Puts the overlay on the page; call the result after drawing each frame. */
function showDebugOverlay(renderer: Renderer) {
  const frameMeter = createFrameMeter();
  const overlay = createDebugOverlay();
  document.body.append(overlay.element);

  return () => {
    const nowMs = performance.now();
    frameMeter.addFrame(nowMs);
    const { render, memory } = renderer.info;
    overlay.update(nowMs, {
      ...frameMeter.read(),
      drawCalls: render.calls,
      triangles: render.triangles,
      textures: memory.textures,
      geometries: memory.geometries,
    });
  };
}
