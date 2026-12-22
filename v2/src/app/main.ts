import { createCubeScene } from "../render/cubeScene";
import { createRenderer } from "../render/renderer";
import { advanceSpin } from "../rules/spin";
import { readSettings } from "./settings";

/** Keeps the cube from jumping after a pause, such as a hidden tab. */
const MAX_FRAME_SECONDS = 0.1;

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

let angle = 0;
let lastFrameMs: number | undefined;

function frame(nowMs: number) {
  const elapsedSeconds = (nowMs - (lastFrameMs ?? nowMs)) / 1000;
  lastFrameMs = nowMs;

  angle = advanceSpin(angle, Math.min(elapsedSeconds, MAX_FRAME_SECONDS));
  cubeScene.draw(renderer, angle);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
