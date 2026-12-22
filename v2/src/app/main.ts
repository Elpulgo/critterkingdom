import { createCubeScene } from "../render/cubeScene";
import { createRenderer } from "../render/renderer";
import { advanceSpin, lerpAngle } from "../rules/spin";
import { TICKS_PER_SECOND } from "../rules/tick";
import { createDebugOverlay } from "../ui/debugOverlay";
import { createFrameMeter } from "./frameMeter";
import { createGameLoop } from "./gameLoop";
import { createPauseController } from "./pause";
import { readSettings } from "./settings";

const TICK_SECONDS = 1 / TICKS_PER_SECOND;

const settings = readSettings(window.location.search);

const canvas = document.createElement("canvas");
document.body.append(canvas);

const renderer = createRenderer(canvas, {
  maxPixelRatio: settings.maxPixelRatio,
});
const cubeScene = createCubeScene();

function fitToWindow() {
  const { innerWidth, innerHeight, devicePixelRatio } = window;
  renderer.resize(innerWidth, innerHeight, devicePixelRatio);
  cubeScene.resize(innerWidth, innerHeight);
}
window.addEventListener("resize", fitToWindow);
fitToWindow();

/** Puts the overlay on the page; call the result after drawing each frame. */
function showDebugOverlay() {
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
const updateDebugOverlay = settings.debug ? showDebugOverlay() : undefined;

let previousAngle = 0;
let angle = 0;
let drawnAngle = 0;

const gameLoop = createGameLoop({
  stepSeconds: TICK_SECONDS,
  // A longer frame slows the game down instead of making it catch up.
  maxFrameSeconds: 0.1,
  update() {
    previousAngle = angle;
    angle = advanceSpin(angle, TICK_SECONDS);
  },
  render(alpha) {
    drawnAngle = lerpAngle(previousAngle, angle, alpha);
    cubeScene.draw(renderer, drawnAngle);
    updateDebugOverlay?.();
  },
  requestFrame: requestAnimationFrame,
  cancelFrame: cancelAnimationFrame,
});

// Resizing wipes the canvas, and a paused loop does not draw it again. This
// matters for a page that is visible without the focus, as in a split screen.
window.addEventListener("resize", () => {
  if (!gameLoop.running && !document.hidden) {
    cubeScene.draw(renderer, drawnAngle);
  }
});

// Starts the loop too, unless the page is opened in a tab in the background.
createPauseController({
  page: { document, window },
  isHidden: () => document.hidden,
  targets: [{ pause: () => gameLoop.stop(), resume: () => gameLoop.start() }],
});
