import { createCubeScene } from "../render/cubeScene";
import { createRenderer } from "../render/renderer";
import { advanceSpin, lerpAngle } from "../rules/spin";
import { TICKS_PER_SECOND } from "../rules/tick";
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

let previousAngle = 0;
let angle = 0;

const gameLoop = createGameLoop({
  stepSeconds: TICK_SECONDS,
  // A longer frame slows the game down instead of making it catch up.
  maxFrameSeconds: 0.1,
  update() {
    previousAngle = angle;
    angle = advanceSpin(angle, TICK_SECONDS);
  },
  render(alpha) {
    cubeScene.draw(renderer, lerpAngle(previousAngle, angle, alpha));
  },
  requestFrame: requestAnimationFrame,
  cancelFrame: cancelAnimationFrame,
});

// Starts the loop too, unless the page is opened in a tab in the background.
createPauseController({
  page: { document, window },
  isHidden: () => document.hidden,
  targets: [{ pause: () => gameLoop.stop(), resume: () => gameLoop.start() }],
});
