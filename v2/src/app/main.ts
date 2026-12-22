import type { Texture } from "three";
import { createBrowserLoader } from "../assets/browserLoader";
import type { AssetLoader } from "../assets/loader";
import { createFollowCamera } from "../render/followCamera";
import { pointerRay } from "../render/pointerRay";
import { createRenderer, type Renderer } from "../render/renderer";
import { screenPoint } from "../render/screenPoint";
import {
  type CharacterSprite,
  createCharacterSprite,
} from "../render/sprites/characterSprite";
import { uprightStretch } from "../render/sprites/spriteGeometry";
import {
  createItemSprites,
  type ItemSprites,
} from "../render/world/itemSprites";
import { createMapScene } from "../render/world/mapScene";
import type { TimeOfDay } from "../rules/critter/species";
import { Vec } from "../rules/geom/geom";
import { t, use } from "../rules/i18n/i18n";
import { worldCommands } from "../rules/input/commands";
import type { Catalog as ItemCatalog } from "../rules/inventory/catalog";
import { createSession } from "../rules/session/session";
import { TICKS_PER_SECOND } from "../rules/tick";
import {
  sameTrackerRows,
  type TrackerRow,
  trackerRows,
} from "../rules/ui/tracker";
import { toWorld } from "../rules/world/space";
import { groundPoint, pickTarget } from "../rules/world/tapPick";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import { createDebugOverlay, type DebugStats } from "../ui/debugOverlay";
import { createDialogueView } from "../ui/dialogueView";
import { createHud } from "../ui/hud";
import { createJoystick } from "../ui/joystick";
import { createOverlay } from "../ui/overlay";
import { createScreens } from "../ui/screens";
import { applyTheme, loadUiFont } from "../ui/theme";
import "../ui/ui.css";
import { createActors } from "./actors";
import { type CharacterSource, loadCharacterArt } from "./characterArt";
import { createFrameMeter } from "./frameMeter";
import { createGameLoop } from "./gameLoop";
import { guardCanvas } from "./input/gestures";
import { createInput } from "./input/input";
import { loadItemCatalog } from "./itemCatalog";
import { createPauseController } from "./pause";
import { openStore } from "./save/localStorageStore";
import { openSaving, type Place, type Saving } from "./save/saving";
import { sessionItems } from "./sessionItems";
import { readMapOverride, readSettings, type Settings } from "./settings";
import { createTalker } from "./talk";
import { loadTalkContent, type TalkContent } from "./talkContent";

const TICK_SECONDS = 1 / TICKS_PER_SECOND;

try {
  const settings = readSettings(window.location.search);
  const loader = await createBrowserLoader();
  const saving = openSaving({
    store: openStore(() => window.localStorage),
    mapOverride: readMapOverride(window.location.search),
    // Browsers leave it out on a page that is served without https.
    storageManager: navigator.storage,
  });
  const map = await loadMap(loader, saving.start.map);
  const [sprites, talkContent, itemCatalog] = await Promise.all([
    loadSprites(loader, map),
    loadTalkContent(
      loader,
      map.npcs.map(({ id }) => id),
      settings.lang,
    ),
    loadItemCatalog(loader),
  ]);
  const itemSprites = await createItemSprites(
    map,
    itemCatalog,
    loader.loadImage,
  );
  showMap(
    map,
    sprites,
    itemSprites,
    talkContent,
    itemCatalog,
    loader,
    settings,
    saving,
  );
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

/**
 * Puts the map, with everybody and every item on it, on the page and starts the
 * game loop. The critter starts where saving says, and saving gets every save
 * from then on.
 */
function showMap(
  map: GameMap,
  sprites: readonly CharacterSprite[],
  itemSprites: ItemSprites,
  { catalog, dialogues, quests, warnings }: TalkContent,
  itemCatalog: ItemCatalog,
  loader: AssetLoader<Texture, unknown>,
  settings: Settings,
  saving: Saving,
) {
  use(catalog);
  warnings.forEach((warning) => console.warn(warning));
  // There is no night yet.
  const timeOfDay = (): TimeOfDay => "day";
  const session = createSession(quests, itemCatalog, {}, timeOfDay);
  const items = sessionItems(session, saving.start.map);
  const actors = createActors(map, Math.random, {
    start: saving.start.position,
    demoWalk: settings.demoWalk,
    items,
  });
  const whereabouts = (): Place => ({
    map: saving.start.map,
    position: actors.player.pos,
  });
  const mapScene = createMapScene(map);
  const { scene, unknown } = mapScene;
  sprites.forEach(({ object }) => scene.add(object));
  scene.add(itemSprites.object);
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

  followCamera.setTarget(toWorld(actors.player.pos));
  followCamera.snap();

  const screens = createScreens(overlay.screens);
  const talker = createTalker({
    dialogues,
    state: session,
    timeOfDay,
    onTalked: session.talkTo,
    t,
    screens,
    view: createDialogueView({
      url: loader.url,
      t,
      onPress: () => talker.press(),
      onPick: (index) => talker.pick(index),
    }),
  });
  /** Whom the camera looks at: the villager who talks, otherwise the critter. */
  function cameraSubject() {
    const speaker = talker.speaker();
    return actors.tapTargets.find(({ id }) => id === speaker) ?? actors.player;
  }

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
      // Characters are drawn this much taller, so their tap boxes are too.
      const stretch = uprightStretch(followCamera.camera.rotation.x);
      return (
        point && { point, target: pickTarget(ray, actors.tapTargets, stretch) }
      );
    },
    touchPad: settings.touchPad,
    // A conversation is played with the game's keys too, unlike other screens.
    worldHasInput: () => !screens.isOpen() || talker.speaker() !== undefined,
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

  let shownQuests: readonly TrackerRow[] = [];
  /** Brings the quest tracker up to date with the session. */
  function showQuests() {
    // Asked for instead of told: the session's onChange leaves out a quest that
    // was just started.
    const rows = trackerRows(session.questEntries());
    if (!sameTrackerRows(rows, shownQuests)) {
      hud.showQuests(rows);
      shownQuests = rows;
    }
  }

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

  /**
   * Where the head of the villager that paw would talk to shows in the overlay.
   * There is none during a conversation. Call it after drawing the villagers.
   */
  function pawTargetHead(): Vec | undefined {
    const target = talker.speaker() ? undefined : actors.pawTarget();
    if (!target) {
      return undefined;
    }
    // The fox comes before the villagers.
    const sprite = sprites[actors.tapTargets.indexOf(target) + 1];
    const { clientWidth, clientHeight } = canvas;
    const head = screenPoint(
      followCamera.camera,
      sprite.overhead(),
      clientWidth,
      clientHeight,
    );
    // The overlay leaves out the notch and the home bar, and the canvas does not.
    const { left, top } = overlay.root.getBoundingClientRect();
    return head?.sub(new Vec(left, top));
  }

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
    itemSprites.update(items.shown);
    hud.showBubble(pawTargetHead());
    showQuests();
    renderer.render(scene, followCamera.camera);
    joystick?.update(input.pad());
  }

  const gameLoop = createGameLoop({
    stepSeconds: TICK_SECONDS,
    // A longer frame slows the game down instead of making it catch up.
    maxFrameSeconds: 0.1,
    update() {
      // Read on every tick, so that no press waits for a screen to close.
      const asked = input.read();
      // Before the talker: the press that ends a conversation is not for the
      // world too.
      const commands = worldCommands(asked, screens.isOpen());
      inputStats.move = commands.move;
      inputStats.pawPresses += Number(commands.paw);
      inputStats.backpackPresses += Number(commands.backpack);

      // Before the actors: the press that starts a conversation does not skip
      // its first line.
      talker.update(TICK_SECONDS, asked);
      const talkTo = actors.update(TICK_SECONDS, commands);
      if (talkTo !== undefined) {
        talker.talkTo(talkTo);
      }
      undrawnSeconds += TICK_SECONDS;
      followCamera.setTarget(toWorld(cameraSubject().pos));
      followCamera.update(TICK_SECONDS);
      saving.flush(whereabouts());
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

  // Closing the tab hides the page, but not every browser sends both events.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      saving.saveNow(whereabouts());
    }
  });
  window.addEventListener("pagehide", ({ persisted }) => {
    saving.saveNow(whereabouts());
    // The browser can show a persisted page again, just as it was.
    if (!persisted) {
      gameLoop.stop();
      sprites.forEach((sprite) => sprite.dispose());
      itemSprites.dispose();
      mapScene.dispose();
    }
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
