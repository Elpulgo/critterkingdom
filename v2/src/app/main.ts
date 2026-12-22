import type { Texture } from "three";
import { createBrowserLoader } from "../assets/browserLoader";
import type { AssetLoader } from "../assets/loader";
import { createFollowCamera } from "../render/followCamera";
import { createRenderer, type Renderer } from "../render/renderer";
import {
  type CharacterSprite,
  createCharacterSprite,
} from "../render/sprites/characterSprite";
import { createMapScene } from "../render/world/mapScene";
import { TICKS_PER_SECOND } from "../rules/tick";
import { toWorld } from "../rules/world/space";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import { createDebugOverlay } from "../ui/debugOverlay";
import { createActors } from "./actors";
import { type CharacterSource, loadCharacterArt } from "./characterArt";
import { createFrameMeter } from "./frameMeter";
import { createGameLoop } from "./gameLoop";
import { createPauseController } from "./pause";
import { readMapName, readSettings } from "./settings";

const TICK_SECONDS = 1 / TICKS_PER_SECOND;

try {
  const loader = await createBrowserLoader();
  const map = await loadMap(loader, readMapName(window.location.search));
  showMap(map, await loadSprites(loader, map));
} catch (error) {
  console.error(error);
  showError(error);
}

async function loadMap(
  loader: AssetLoader<Texture, unknown>,
  name: string,
): Promise<GameMap> {
  const { map } = await loader.loadMap(name);
  return parseMap(map);
}

/**
 * Makes the sprites of everybody on the map, in the order that createActors has
 * them: the fox, then the villagers.
 */
function loadSprites(
  loader: AssetLoader<Texture, unknown>,
  map: GameMap,
): Promise<CharacterSprite[]> {
  const sources: CharacterSource[] = [
    { rig: "fox" },
    ...map.npcs.map(({ id }) => ({ sprite: `npcs/${id}` })),
  ];
  return Promise.all(
    sources.map(async (source) => {
      const art = await loadCharacterArt(loader, source);
      return createCharacterSprite(art.character, art.texture, art.atlas);
    }),
  );
}

function showError(error: unknown) {
  const message = document.createElement("p");
  message.setAttribute("role", "alert");
  message.textContent = error instanceof Error ? error.message : String(error);
  document.body.append(message);
}

/** Puts the map and everybody on it on the page and starts the game loop. */
function showMap(map: GameMap, sprites: readonly CharacterSprite[]) {
  const settings = readSettings(window.location.search);
  const actors = createActors(map, Math.random, {
    demoWalk: settings.demoWalk,
  });
  const mapScene = createMapScene(map);
  const { scene, unknown } = mapScene;
  sprites.forEach(({ object }) => scene.add(object));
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

  followCamera.setTarget(toWorld(actors.player.pos));
  followCamera.snap();

  const updateDebugOverlay = settings.debug
    ? showDebugOverlay(renderer)
    : undefined;

  let drawnAlpha = 0;
  /** How far the animations must still advance in the next frame. */
  let undrawnSeconds = 0;
  function draw() {
    // Placed first, because the sprites turn to where the camera is now.
    followCamera.apply(drawnAlpha);
    actors.states(drawnAlpha).forEach((state, i) =>
      sprites[i].update(
        {
          ...state,
          face: "default",
          lift: 0,
          dtSeconds: undrawnSeconds,
        },
        followCamera.camera,
      ),
    );
    undrawnSeconds = 0;
    renderer.render(scene, followCamera.camera);
  }

  const gameLoop = createGameLoop({
    stepSeconds: TICK_SECONDS,
    // A longer frame slows the game down instead of making it catch up.
    maxFrameSeconds: 0.1,
    update() {
      actors.update(TICK_SECONDS);
      undrawnSeconds += TICK_SECONDS;
      followCamera.setTarget(toWorld(actors.player.pos));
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

  window.addEventListener("pagehide", ({ persisted }) => {
    // The browser can show a persisted page again, just as it was.
    if (!persisted) {
      gameLoop.stop();
      sprites.forEach((sprite) => sprite.dispose());
      mapScene.dispose();
    }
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
