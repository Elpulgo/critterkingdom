import type { Camera, Object3D, PerspectiveCamera, Texture } from "three";
import { createBrowserLoader, fetchManifest } from "../assets/browserLoader";
import type { AssetLoader } from "../assets/loader";
import { createFollowCamera } from "../render/followCamera";
import { createCharacterModel } from "../render/models/characterModel";
import { loadGltfFoxes } from "../render/models/gltfFox";
import { FOX } from "../render/models/playable";
import { pointerRay } from "../render/pointerRay";
import { createRenderer, type Renderer } from "../render/renderer";
import {
  type CharacterState,
  createCharacterSprite,
} from "../render/sprites/characterSprite";
import { createMapScene } from "../render/world/mapScene";
import { Rect, Vec } from "../rules/geom/geom";
import { TICKS_PER_SECOND } from "../rules/tick";
import { toWorld } from "../rules/world/space";
import { groundPoint } from "../rules/world/tapPick";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import {
  type ArtStyle,
  findGltfFox,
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
  gltf: "Blender glTF",
};

/** A fox in any of the styles. */
interface Fox {
  readonly object: Object3D;
  /** Places and poses the fox for the next frame, as the camera sees it. */
  update(state: CharacterState, camera: Camera): void;
}

/** The foxes of one style, and the text below them. */
interface Slot {
  readonly name: string;
  readonly foxes: readonly Fox[];
}

const canvas = document.querySelector("canvas")!;
const result = document.querySelector("pre")!;
const slotNames = document.querySelector("ul")!;

try {
  const settings = readArtSpikeSettings(window.location.search);
  const loader = await createBrowserLoader();
  const { map } = await loader.loadMap("village");
  const { maxPixelRatio } = readSettings(window.location.search);
  const renderer = createRenderer(canvas, { maxPixelRatio });
  const slots = await Promise.all(
    settings.styles.map((style) =>
      loadSlot(loader, renderer, style, settings.count),
    ),
  );
  showVillage(parseMap(map), slots, settings.count, renderer);
} catch (error) {
  // An AssetError says itself which asset failed, where and why.
  result.textContent = String(error);
  throw error;
}

async function loadSlot(
  loader: AssetLoader<Texture, unknown>,
  renderer: Renderer,
  style: ArtStyle,
  count: number,
): Promise<Slot> {
  if (style === "gltf") {
    return loadGltfSlot(loader, renderer, count);
  }
  // Every fox has a texture or a geometry of its own, as different characters
  // on a map would have.
  const foxes = await Promise.all(
    Array.from({ length: count }, () =>
      style === "sprite" ? loadSpriteFox(loader) : loadPrimitivesFox(loader),
    ),
  );
  return { name: SLOT_NAMES[style], foxes };
}

/**
 * The slot of the model made in Blender. It has no foxes, only a text that says
 * why, while the file is missing or when it cannot be loaded.
 */
async function loadGltfSlot(
  loader: AssetLoader<Texture, unknown>,
  renderer: Renderer,
  count: number,
): Promise<Slot> {
  const name = SLOT_NAMES.gltf;
  const path = findGltfFox(await fetchManifest());
  if (path === undefined) {
    return { name: `${name}: this model is not made yet`, foxes: [] };
  }
  try {
    const foxes = await loadGltfFoxes(loader.url(path), count, renderer);
    window.addEventListener("pagehide", () =>
      foxes.forEach((fox) => fox.dispose()),
    );
    return { name, foxes };
  } catch (error) {
    console.error(error);
    return { name: `${name}: ${path} failed to load. ${error}`, foxes: [] };
  }
}

async function loadSpriteFox(
  loader: AssetLoader<Texture, unknown>,
): Promise<Fox> {
  const art = await loadCharacterArt(loader, { rig: "fox" });
  const sprite = createCharacterSprite(art.character, art.texture, art.atlas);
  return { object: sprite.object, update: sprite.update };
}

async function loadPrimitivesFox(
  loader: AssetLoader<Texture, unknown>,
): Promise<Fox> {
  const rig = await loader.loadJson("data/rigs/fox.json");
  const { mesh, update } = createCharacterModel(FOX, { rig });
  return { object: mesh, update };
}

/** Draws the village with the foxes of each slot walking on the spot in it. */
function showVillage(
  map: GameMap,
  slots: readonly Slot[],
  count: number,
  renderer: Renderer,
) {
  const { scene } = createMapScene(map);
  slots.forEach(({ foxes }) =>
    foxes.forEach(({ object }) => scene.add(object)),
  );
  slotNames.replaceChildren(
    ...slots.map(({ name }) => {
      const item = document.createElement("li");
      item.textContent = name;
      return item;
    }),
  );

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
    places = slotsOf(feetArea(camera), slots.length).map((slot) =>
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
      slots.forEach(({ foxes }, slot) =>
        foxes.forEach((fox, i) =>
          fox.update(
            {
              position: toWorld(places[slot][i]),
              facing: "down",
              walking: true,
              face: "default",
              lift: 0,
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
