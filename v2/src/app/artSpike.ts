import type { Camera, Object3D, PerspectiveCamera, Texture } from "three";
import { createBrowserLoader } from "../assets/browserLoader";
import type { AssetLoader } from "../assets/loader";
import { createFollowCamera } from "../render/followCamera";
import { createFoxModel, type FoxState } from "../render/models/foxModel";
import { pointerRay } from "../render/pointerRay";
import { createRenderer } from "../render/renderer";
import { createCharacterSprite } from "../render/sprites/characterSprite";
import { createMapScene } from "../render/world/mapScene";
import { Rect, Vec } from "../rules/geom/geom";
import { TICKS_PER_SECOND } from "../rules/tick";
import { toWorld } from "../rules/world/space";
import { groundPoint } from "../rules/world/tapPick";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import {
  type ArtSpikeSettings,
  type ArtStyle,
  foxPlaces,
  readArtSpikeSettings,
  slotsOf,
} from "./artSpikeSettings";
import { loadCharacterArt } from "./characterArt";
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
 * and height. It leaves room for their heads, and for the slots' names below.
 */
const FEET_AREA = { left: 0.1, right: 0.9, top: 0.2, bottom: 0.85 };

/** Rewriting the text costs frame time too, so it is not done every frame. */
const REWRITE_INTERVAL_MS = 500;

/** What the page says below each slot. */
const SLOT_NAMES: Readonly<Record<ArtStyle, string>> = {
  sprite: "Sprite",
  primitives: "Primitives in code",
  gltf: "Blender glTF: this model is not made yet",
};

/** A fox in any of the styles. */
interface Fox {
  readonly object: Object3D;
  /** Places and poses the fox for the next frame, as the camera sees it. */
  update(state: FoxState, camera: Camera): void;
}

const canvas = document.querySelector("canvas")!;
const result = document.querySelector("pre")!;
const slotNames = document.querySelector("ul")!;

try {
  const settings = readArtSpikeSettings(window.location.search);
  const loader = await createBrowserLoader();
  const { map } = await loader.loadMap("village");
  const slots = await Promise.all(
    settings.styles.map((style) => loadFoxes(loader, style, settings.count)),
  );
  showVillage(parseMap(map), slots, settings);
} catch (error) {
  // An AssetError says itself which asset failed, where and why.
  result.textContent = String(error);
  throw error;
}

/** Makes the foxes of one slot. There are none in a style without a model. */
async function loadFoxes(
  loader: AssetLoader<Texture, unknown>,
  style: ArtStyle,
  count: number,
): Promise<Fox[]> {
  if (style === "gltf") {
    return [];
  }
  // Every fox has a texture or a geometry of its own, as different characters
  // on a map would have.
  return Promise.all(
    Array.from({ length: count }, () =>
      style === "sprite" ? loadSpriteFox(loader) : createPrimitivesFox(),
    ),
  );
}

async function loadSpriteFox(
  loader: AssetLoader<Texture, unknown>,
): Promise<Fox> {
  const art = await loadCharacterArt(loader, { rig: "fox" });
  const sprite = createCharacterSprite(art.character, art.texture, art.atlas);
  return {
    object: sprite.object,
    update: (state, camera) =>
      sprite.update({ ...state, face: "default", lift: 0 }, camera),
  };
}

function createPrimitivesFox(): Fox {
  const { mesh, update } = createFoxModel();
  return { object: mesh, update };
}

/** Draws the village with the foxes of each slot walking on the spot in it. */
function showVillage(
  map: GameMap,
  slots: readonly (readonly Fox[])[],
  { styles, count }: ArtSpikeSettings,
) {
  const { scene } = createMapScene(map);
  slots.flat().forEach(({ object }) => scene.add(object));
  slotNames.replaceChildren(
    ...styles.map((style) => {
      const name = document.createElement("li");
      name.textContent = SLOT_NAMES[style];
      return name;
    }),
  );

  const { maxPixelRatio } = readSettings(window.location.search);
  const renderer = createRenderer(canvas, { maxPixelRatio });
  renderer.enableStaticShadows();
  renderer.renderShadowsNextFrame();

  const followCamera = createFollowCamera(map);
  const { camera } = followCamera;
  followCamera.setTarget(toWorld(FOCUS));
  /** Where the feet of the foxes of each slot are. */
  let places: Vec[][] = [];
  function fitToWindow() {
    const { innerWidth, innerHeight, devicePixelRatio } = window;
    renderer.resize(innerWidth, innerHeight, devicePixelRatio);
    followCamera.resize(innerWidth, innerHeight);
    followCamera.snap();
    followCamera.apply(1);
    places = slotsOf(feetArea(camera), styles.length).map((slot) =>
      foxPlaces(count, slot),
    );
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
      `Foxes      ${count} of each style`,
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
      slots.forEach((foxes, slot) =>
        foxes.forEach((fox, i) =>
          fox.update(
            {
              position: toWorld(places[slot][i]),
              facing: "down",
              walking: true,
              dtSeconds: undrawnSeconds,
            },
            camera,
          ),
        ),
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
