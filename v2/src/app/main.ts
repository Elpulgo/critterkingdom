import { createBrowserLoader } from "../assets/browserLoader";
import { createFollowCamera } from "../render/followCamera";
import { pointerRay } from "../render/pointerRay";
import { createRenderer, type Renderer } from "../render/renderer";
import { createMapScene } from "../render/world/mapScene";
import { createPlayerMarker } from "../render/world/playerMarker";
import { Player } from "../rules/entity/player";
import { Vec } from "../rules/geom/geom";
import { type TapTarget, worldCommands } from "../rules/input/commands";
import { TICKS_PER_SECOND } from "../rules/tick";
import { PointerWalk } from "../rules/world/pointerWalk";
import { toWorld } from "../rules/world/space";
import { groundPoint, pickTarget } from "../rules/world/tapPick";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import { standingWalls, walkableArea } from "../rules/world/walls";
import { createDebugOverlay, type DebugStats } from "../ui/debugOverlay";
import { createHud } from "../ui/hud";
import { createJoystick } from "../ui/joystick";
import { createOverlay } from "../ui/overlay";
import { createScreens } from "../ui/screens";
import { applyTheme, loadUiFont } from "../ui/theme";
import "../ui/ui.css";
import { createFrameMeter } from "./frameMeter";
import { createGameLoop } from "./gameLoop";
import { guardCanvas } from "./input/gestures";
import { createInput } from "./input/input";
import { createPauseController } from "./pause";
import { readMapName, readSettings } from "./settings";

const TICK_SECONDS = 1 / TICKS_PER_SECOND;

type Loader = Awaited<ReturnType<typeof createBrowserLoader>>;

/** What a tap can pick. Nobody but the player is on the map yet. */
const TAP_TARGETS: readonly TapTarget[] = [];

try {
  const loader = await createBrowserLoader();
  const map = await loadMap(loader, readMapName(window.location.search));
  showMap(map, loader);
} catch (error) {
  console.error(error);
  showError(error);
}

async function loadMap(loader: Loader, name: string): Promise<GameMap> {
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
function showMap(map: GameMap, loader: Loader) {
  const settings = readSettings(window.location.search);
  const { scene, unknown } = createMapScene(map);
  if (unknown.length > 0) {
    console.warn(`Props without a model are not shown: ${unknown.join(", ")}`);
  }

  const canvas = document.createElement("canvas");
  const overlay = createOverlay();
  applyTheme(overlay.root, loader.url);
  void loadUiFont(loader.url);
  document.body.append(canvas, overlay.root);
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

  const middle = new Vec(map.cols / 2, map.rows / 2);
  const player = new Player(map.defaultSpawn() ?? middle);
  const walls = standingWalls(map);
  player.walls = walls;
  const area = walkableArea(map);
  const pointerWalk = new PointerWalk();
  // Where the player was on the tick before, to draw it between the two.
  let previousPos = player.pos;
  const playerMarker = createPlayerMarker();
  scene.add(playerMarker.object);
  followCamera.setTarget(toWorld(player.pos));
  followCamera.snap();

  const screens = createScreens(overlay.screens);
  guardCanvas(canvas);
  const input = createInput({
    canvas,
    page: window,
    // Browsers leave it out on a page that is served without https.
    getGamepads: () => navigator.getGamepads?.() ?? [],
    pick(x, y) {
      const { clientWidth, clientHeight } = canvas;
      const ray = pointerRay(
        followCamera.camera,
        x,
        y,
        clientWidth,
        clientHeight,
      );
      const point = groundPoint(ray);
      return point && { point, target: pickTarget(ray, TAP_TARGETS) };
    },
    touchPad: settings.touchPad,
    worldHasInput: () => !screens.isOpen(),
  });
  const hud = createHud({
    url: loader.url,
    onPaw: () => input.press("paw"),
    onBackpack: () => input.press("backpack"),
  });
  // Nothing can hurt the critter yet, so it keeps the petals it starts with.
  hud.update({ petals: 3, maxPetals: 3 });
  overlay.hud.append(hud.element);
  // Also reports the size once at the start, before the first frame is shown.
  new ResizeObserver(([{ contentRect }]) => hud.resize(contentRect)).observe(
    overlay.root,
  );

  const joystick = settings.touchPad ? createJoystick() : undefined;
  if (joystick) {
    document.body.append(joystick.element);
  }
  const inputStats: InputStats = {
    move: new Vec(0, 0),
    pawPresses: 0,
    backpackPresses: 0,
  };

  const updateDebugOverlay = settings.debug
    ? showDebugOverlay(renderer, inputStats)
    : undefined;

  let drawnAlpha = 0;
  function draw() {
    followCamera.apply(drawnAlpha);
    playerMarker.place(previousPos, player.pos, drawnAlpha);
    renderer.render(scene, followCamera.camera);
    joystick?.update(input.pad());
  }

  const gameLoop = createGameLoop({
    stepSeconds: TICK_SECONDS,
    // A longer frame slows the game down instead of making it catch up.
    maxFrameSeconds: 0.1,
    update() {
      // Read on every tick, so that no press waits for a screen to close.
      const commands = worldCommands(input.read(), screens.isOpen());
      inputStats.move = commands.move;
      inputStats.pawPresses += Number(commands.paw);
      inputStats.backpackPresses += Number(commands.backpack);

      pointerWalk.steer(player, commands, walls, area);
      if (commands.paw) {
        // Along the way the player faces.
        player.swing(new Vec(0, 0));
      }
      previousPos = player.pos;
      player.update(TICK_SECONDS, commands.move, area);

      followCamera.setTarget(toWorld(player.pos));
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

/** What the debug overlay shows of the player's input; every tick updates it. */
type InputStats = Pick<DebugStats, "move" | "pawPresses" | "backpackPresses">;

/** Puts the overlay on the page; call the result after drawing each frame. */
function showDebugOverlay(renderer: Renderer, inputStats: InputStats) {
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
      ...inputStats,
    });
  };
}
