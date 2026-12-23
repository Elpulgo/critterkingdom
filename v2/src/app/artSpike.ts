import type { PerspectiveCamera } from "three";
import { createBrowserLoader } from "../assets/browserLoader";
import { createFollowCamera } from "../render/followCamera";
import {
  type CharacterModel,
  createCharacterModel,
} from "../render/models/characterModel";
import { FOX } from "../render/models/playable";
import { pointerRay } from "../render/pointerRay";
import { createRenderer, type Renderer } from "../render/renderer";
import { createMapScene } from "../render/world/mapScene";
import { Rect, Vec } from "../rules/geom/geom";
import { TICKS_PER_SECOND } from "../rules/tick";
import { toWorld } from "../rules/world/space";
import { groundPoint } from "../rules/world/tapPick";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import { foxPlaces, readArtSpikeSettings } from "./artSpikeSettings";
import { createFrameMeter } from "./frameMeter";
import { createGameLoop } from "./gameLoop";
import { readSettings } from "./settings";

const TICK_SECONDS = 1 / TICKS_PER_SECOND;

/**
 * What the camera looks at in the village: open grass, with the big tree, the
 * path and the pond around it.
 */
const FOCUS = new Vec(21, 25);

/**
 * The part of the picture that the foxes' feet stay in, as shares of its width
 * and height. It leaves room for their heads.
 */
const FEET_AREA = { left: 0.1, right: 0.9, top: 0.2, bottom: 0.85 };

/** Rewriting the text costs frame time too, so it is not done every frame. */
const REWRITE_INTERVAL_MS = 500;

const canvas = document.querySelector("canvas")!;
const result = document.querySelector("pre")!;

try {
  const { count } = readArtSpikeSettings(window.location.search);
  const loader = await createBrowserLoader();
  const { map } = await loader.loadMap("village");
  const rig = await loader.loadJson("data/rigs/fox.json");
  const { maxPixelRatio } = readSettings(window.location.search);
  const renderer = createRenderer(canvas, { maxPixelRatio });
  // Every fox has a geometry of its own, as different characters on a map would
  // have.
  const foxes = Array.from({ length: count }, () =>
    createCharacterModel(FOX, { rig }),
  );
  showVillage(parseMap(map), foxes, renderer);
} catch (error) {
  // An AssetError says itself which asset failed, where and why.
  result.textContent = String(error);
  throw error;
}

/** Draws the village with the foxes walking on the spot in it. */
function showVillage(
  map: GameMap,
  foxes: readonly CharacterModel[],
  renderer: Renderer,
) {
  const { scene } = createMapScene(map);
  foxes.forEach(({ object }) => scene.add(object));

  renderer.enableStaticShadows();
  renderer.renderShadowsNextFrame();

  const followCamera = createFollowCamera(map);
  const { camera } = followCamera;
  followCamera.setTarget(toWorld(FOCUS));
  /** Where the feet of each fox are. */
  let places: Vec[] = [];
  function fitToWindow() {
    const { innerWidth, innerHeight, devicePixelRatio } = window;
    renderer.resize(innerWidth, innerHeight, devicePixelRatio);
    followCamera.resize(innerWidth, innerHeight);
    followCamera.snap();
    followCamera.apply(1);
    places = foxPlaces(foxes.length, feetArea(camera));
  }
  fitToWindow();
  window.addEventListener("resize", fitToWindow);

  const frameMeter = createFrameMeter();
  let lastRewriteMs = -Infinity;
  /** Call it after drawing each frame. */
  function showCosts() {
    const nowMs = performance.now();
    frameMeter.addFrame(nowMs);
    if (nowMs - lastRewriteMs < REWRITE_INTERVAL_MS) {
      return;
    }
    lastRewriteMs = nowMs;
    const { framesPerSecond, frameMs } = frameMeter.read();
    const { calls, triangles } = renderer.info.render;
    result.textContent = [
      `Foxes      ${foxes.length}`,
      `Frame time ${frameMs.toFixed(1)} ms`,
      `FPS        ${framesPerSecond.toFixed(0)}`,
      `Draw calls ${calls}`,
      `Triangles  ${triangles}`,
    ].join("\n");
  }

  let undrawnSeconds = 0;
  createGameLoop({
    stepSeconds: TICK_SECONDS,
    maxFrameSeconds: 0.1,
    update() {
      undrawnSeconds += TICK_SECONDS;
    },
    render() {
      foxes.forEach((fox, i) =>
        fox.update({
          position: toWorld(places[i]),
          facing: "down",
          walking: true,
          face: "default",
          lift: 0,
          dtSeconds: undrawnSeconds,
        }),
      );
      undrawnSeconds = 0;
      renderer.render(scene, camera);
      showCosts();
    },
    requestFrame: requestAnimationFrame,
    cancelFrame: cancelAnimationFrame,
  }).start();
}

/**
 * The rectangle on the ground that shows in FEET_AREA of the picture. The
 * camera sees less to the sides the nearer the ground is, so the rectangle is
 * as wide as the nearest edge.
 */
function feetArea(camera: PerspectiveCamera): Rect {
  const { left, right, top, bottom } = FEET_AREA;
  // The camera looks down, so every line of sight meets the ground.
  const seenAt = (x: number, y: number) =>
    groundPoint(pointerRay(camera, x, y, 1, 1))!;
  return new Rect(
    new Vec(seenAt(left, bottom).x, seenAt(left, top).y),
    seenAt(right, bottom),
  );
}
