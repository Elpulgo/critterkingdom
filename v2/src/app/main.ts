import { createCubeScene } from "../render/cubeScene";
import { advanceSpin } from "../rules/spin";

/** Keeps the cube from jumping after a pause, such as a hidden tab. */
const MAX_FRAME_SECONDS = 0.1;

const canvas = document.createElement("canvas");
document.body.append(canvas);

const cubeScene = createCubeScene(canvas);

function fitToWindow() {
  cubeScene.resize(
    window.innerWidth,
    window.innerHeight,
    window.devicePixelRatio,
  );
}
window.addEventListener("resize", fitToWindow);
fitToWindow();

let angle = 0;
let lastFrameMs: number | undefined;

function frame(nowMs: number) {
  const elapsedSeconds = (nowMs - (lastFrameMs ?? nowMs)) / 1000;
  lastFrameMs = nowMs;

  angle = advanceSpin(angle, Math.min(elapsedSeconds, MAX_FRAME_SECONDS));
  cubeScene.draw(angle);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
