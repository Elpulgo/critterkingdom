import type { Texture } from "three";
import { createBrowserLoader } from "../assets/browserLoader";
import type { AssetLoader } from "../assets/loader";
import { createFollowCamera } from "../render/followCamera";
import {
  type CharacterModel,
  createCharacterModel,
} from "../render/models/characterModel";
import { describeCharacter } from "../render/models/roster";
import { createRenderer, type Renderer } from "../render/renderer";
import { screenPoint } from "../render/screenPoint";
import {
  createItemSprites,
  type ItemSprites,
} from "../render/world/itemSprites";
import { createMapScene } from "../render/world/mapScene";
import { type Drop, parsePotDrops } from "../rules/combat/drops";
import type { TimeOfDay } from "../rules/critter/species";
import { Vec } from "../rules/geom/geom";
import { createAtlas, type Here } from "../rules/guide/guide";
import { t, use } from "../rules/i18n/i18n";
import { worldCommands } from "../rules/input/commands";
import type { Catalog as ItemCatalog } from "../rules/inventory/catalog";
import type { Quest } from "../rules/quest/definition";
import { snapshotSession } from "../rules/session/state";
import { TICKS_PER_SECOND } from "../rules/tick";
import type { Arrow } from "../rules/ui/arrow";
import {
  sameTrackerRows,
  type TrackerRow,
  trackerRows,
} from "../rules/ui/tracker";
import { toWorld } from "../rules/world/space";
import { type GameMap, parseMap } from "../rules/world/tilemap";
import { createBackpackView } from "../ui/backpackView";
import { createDebugOverlay, type DebugStats } from "../ui/debugOverlay";
import { createDialogueView } from "../ui/dialogueView";
import { createHud } from "../ui/hud";
import { createJoystick } from "../ui/joystick";
import { createOverlay } from "../ui/overlay";
import { createScreens } from "../ui/screens";
import { createStartScreen } from "../ui/startScreen";
import { applyTheme, loadUiFont } from "../ui/theme";
import "../ui/ui.css";
import { createActors } from "./actors";
import { createBackpack } from "./backpack";
import { createCelebrator } from "./celebrate";
import { type DownloadEntry, downloadTotal } from "./downloadSize";
import { createFrameMeter } from "./frameMeter";
import { createGameLoop } from "./gameLoop";
import { guideArrow, guideTarget } from "./guideArrow";
import { guardCanvas } from "./input/gestures";
import { createInput } from "./input/input";
import { loadItemCatalog } from "./itemCatalog";
import { createPauseController } from "./pause";
import { pickAt } from "./pick";
import { loadQuests } from "./quests";
import { openStore } from "./save/localStorageStore";
import { openSaving, type Place, type Saving } from "./save/saving";
import { sessionItems } from "./sessionItems";
import { openSession } from "./sessionSave";
import { readMapOverride, readSettings, type Settings } from "./settings";
import { createStartTimer } from "./startTimer";
import { createTalker } from "./talk";
import { loadCatalog, loadTalkContent, type TalkContent } from "./talkContent";

const TICK_SECONDS = 1 / TICKS_PER_SECOND;

/** Nothing can hurt the critter yet, so it keeps the petals it starts with. */
const PETALS = { petals: 3, maxPetals: 3 };

/** More files than the whole game has. */
const MAX_COUNTED_DOWNLOADS = 2000;

const startTimer = createStartTimer();
const canvas = document.createElement("canvas");
const overlay = createOverlay();
const screens = createScreens(overlay.screens);
document.body.append(canvas, overlay.root);

try {
  const settings = readSettings(window.location.search);
  if (settings.debug) {
    // Browsers list only the first 250 files, and the game comes close to that.
    performance.setResourceTimingBufferSize(MAX_COUNTED_DOWNLOADS);
  }
  const loader = await createBrowserLoader();
  applyTheme(overlay.root, loader.url);
  void loadUiFont(loader.url);
  // Before everything else, because the start button has a text.
  use(await loadCatalog(loader, settings.lang));
  const startScreen = createStartScreen({
    label: t("ui.title.continue"),
    // Uses what is loaded below: the button cannot be pressed before setReady.
    onStart() {
      startTimer.pressed(performance.now());
      screens.hide();
      try {
        showMap(
          map,
          models,
          itemSprites,
          talkContent,
          quests,
          itemCatalog,
          potDrops,
          loader,
          settings,
          saving,
        );
      } catch (error) {
        showError(error);
      }
    },
  });
  screens.show(startScreen);

  const saving = openSaving({
    store: openStore(() => window.localStorage),
    mapOverride: readMapOverride(window.location.search),
    // Browsers leave it out on a page that is served without https.
    storageManager: navigator.storage,
  });
  const map = await loadMap(loader, saving.start.map);
  const [models, talkContent, quests, itemCatalog, potDrops] =
    await Promise.all([
      loadModels(loader, map),
      loadTalkContent(
        loader,
        map.npcs.map(({ id }) => id),
        settings.lang,
      ),
      loadQuests(loader),
      loadItemCatalog(loader),
      loader.loadJson("data/pots.json").then(parsePotDrops),
    ]);
  const itemSprites = await createItemSprites(
    map,
    itemCatalog,
    loader.loadImage,
    potDrops,
  );
  startScreen.setReady();
  startTimer.ready(performance.now());
} catch (error) {
  screens.hide();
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
 * Makes the models of everybody on the map, in the order that createActors has
 * them: the fox, then the villagers. Rejects, naming the villager, when the map
 * has one without a model.
 */
async function loadModels(
  loader: AssetLoader<Texture, unknown>,
  map: GameMap,
): Promise<CharacterModel[]> {
  const villagers = map.npcs.map(({ id }) => describeCharacter("villager", id));
  const rig = await loader.loadJson("data/rigs/fox.json");
  return [
    createCharacterModel(describeCharacter("playable", "fox"), { rig }),
    ...villagers.map((villager) => createCharacterModel(villager)),
  ];
}

function showError(error: unknown) {
  console.error(error);
  const message = document.createElement("p");
  message.setAttribute("role", "alert");
  message.textContent = error instanceof Error ? error.message : String(error);
  document.body.append(message);
}

/**
 * Draws the map, with everybody and every item on it, on the canvas and starts
 * the game loop. The critter starts where saving says, with the session of the
 * loaded save, and saving gets every save from then on.
 */
function showMap(
  map: GameMap,
  models: readonly CharacterModel[],
  itemSprites: ItemSprites,
  { dialogues, warnings }: TalkContent,
  quests: readonly Quest[],
  itemCatalog: ItemCatalog,
  potDrops: readonly Drop[],
  loader: AssetLoader<Texture, unknown>,
  settings: Settings,
  saving: Saving,
) {
  warnings.forEach((warning) => console.warn(warning));
  // There is no night yet.
  const timeOfDay = (): TimeOfDay => "day";
  const session = openSession({
    saving,
    quests,
    catalog: itemCatalog,
    timeOfDay,
  });
  const items = sessionItems(session, saving.start.map);
  const actors = createActors(map, Math.random, {
    start: saving.start.position,
    demoWalk: settings.demoWalk,
    items,
    potDrops,
  });
  const whereabouts = (): Place => ({
    map: saving.start.map,
    position: actors.player.pos,
  });
  const mapScene = createMapScene(map);
  const { scene, unknown } = mapScene;
  models.forEach(({ object }) => scene.add(object));
  // The fox comes first.
  models[0].setHat(session.inventory().hat());
  scene.add(itemSprites.object);
  if (unknown.length > 0) {
    console.warn(`Props without a model are not shown: ${unknown.join(", ")}`);
  }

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
  const celebrator = createCelebrator({
    session,
    items: itemCatalog,
    lang: settings.lang,
    t,
    url: loader.url,
    rng: Math.random,
    screens,
  });
  const backpack = createBackpack({
    session,
    catalog: itemCatalog,
    lang: settings.lang,
    t,
    screens,
    view: createBackpackView({
      url: loader.url,
      t,
      onTile: (id) => backpack.tap(id),
      onClose: () => backpack.close(),
    }),
    // The fox comes first.
    onHat: (id) => models[0].setHat(id),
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
      const size = { width: canvas.clientWidth, height: canvas.clientHeight };
      return pickAt(followCamera.camera, x, y, size, actors.tapTargets);
    },
    touchPad: settings.touchPad,
    // Conversations and celebrations are played with the game's keys too, unlike
    // other screens.
    worldHasInput: () =>
      !screens.isOpen() ||
      talker.speaker() !== undefined ||
      celebrator.isOpen(),
  });
  const hud = createHud({
    url: loader.url,
    onPaw: () => input.press("paw"),
    onBackpack: () => input.press("backpack"),
  });
  hud.update(PETALS);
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

  // Only this map: there is no way to another one yet.
  const { npcs, items: spawns, warps } = map;
  const atlas = createAtlas([
    { name: saving.start.map, npcs, items: spawns, warps },
  ]);
  const here: Here = {
    map: saving.start.map,
    get player() {
      return actors.player.pos;
    },
    npcPos: (id) =>
      actors.tapTargets.find(
        (target) => target.kind === "villager" && target.id === id,
      )?.pos,
    itemShown: (_map, spawn) => items.shown(spawn),
  };
  /**
   * The arrow to the goal of the top quest in the tracker. There is none while a
   * screen is open. Call it after placing the camera.
   */
  function arrowToGoal(): Arrow | undefined {
    if (!settings.guideArrow || screens.isOpen()) {
      return undefined;
    }
    const target = guideTarget(atlas, session.questEntries(), here);
    return (
      target &&
      guideArrow(target, {
        map,
        critter: actors.player.pos,
        camera: followCamera.camera,
        canvas: { width: canvas.clientWidth, height: canvas.clientHeight },
        overlay: overlay.root.getBoundingClientRect(),
        maxPetals: PETALS.maxPetals,
        questCount: shownQuests.length,
      })
    );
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
   * There is none while a screen is open. Call it after drawing the villagers.
   */
  function pawTargetHead(): Vec | undefined {
    const target = screens.isOpen() ? undefined : actors.pawTarget();
    if (!target) {
      return undefined;
    }
    // The fox comes before the villagers.
    const model = models[actors.tapTargets.indexOf(target) + 1];
    const { clientWidth, clientHeight } = canvas;
    const head = screenPoint(
      followCamera.camera,
      model.overhead(),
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
    // Placed first, because the bubble and the arrow show where the camera sees
    // them now.
    followCamera.apply(drawnAlpha);
    actors.states(drawnAlpha).forEach((state, i) =>
      models[i].update({
        ...state,
        face: "default",
        lift: 0,
        dtSeconds: undrawnSeconds,
      }),
    );
    itemSprites.update(items.shown, actors.leftByPot, undrawnSeconds);
    undrawnSeconds = 0;
    if (mapScene.showPots(actors.potStands)) {
      renderer.renderShadowsNextFrame();
    }
    showQuests();
    // Both are worked out before either is shown: a change to the page between
    // them would make the browser lay it out twice.
    const head = pawTargetHead();
    const arrow = arrowToGoal();
    hud.showBubble(head);
    hud.showArrow(arrow);
    renderer.render(scene, followCamera.camera);
    startTimer.firstFrame(performance.now());
    joystick?.update(input.pad());
  }

  const gameLoop = createGameLoop({
    stepSeconds: TICK_SECONDS,
    // A longer frame slows the game down instead of making it catch up.
    maxFrameSeconds: 0.1,
    update() {
      // Read on every tick, so that no press waits for a screen to close.
      const asked = input.read();
      // Before the talker and the celebrator: the press that closes a screen is
      // not for the world too.
      const commands = worldCommands(asked, screens.isOpen());
      inputStats.move = commands.move;
      inputStats.pawPresses += Number(commands.paw);
      inputStats.backpackPresses += Number(commands.backpack);

      // Before the actors: the press that starts a conversation does not skip
      // its first line.
      talker.update(TICK_SECONDS, asked);
      const talkTo = actors.update(TICK_SECONDS, commands);
      // A walk goes on behind a celebration and the backpack, but no conversation
      // opens over them.
      if (talkTo !== undefined && !celebrator.isOpen() && !backpack.isOpen()) {
        talker.talkTo(talkTo);
      }
      // After everything that can complete a quest or close a screen.
      celebrator.update(TICK_SECONDS, asked);
      // Last, so that it opens over neither a conversation nor a celebration.
      backpack.update(commands.backpack);
      undrawnSeconds += TICK_SECONDS;
      followCamera.setTarget(toWorld(cameraSubject().pos));
      followCamera.update(TICK_SECONDS);
      saving.flush(whereabouts(), snapshotSession(session));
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
      saving.saveNow(whereabouts(), snapshotSession(session));
    }
  });
  window.addEventListener("pagehide", ({ persisted }) => {
    saving.saveNow(whereabouts(), snapshotSession(session));
    // The browser can show a persisted page again, just as it was.
    if (!persisted) {
      gameLoop.stop();
      models.forEach((model) => model.dispose());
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
    overlay.update(nowMs, () => {
      const { render, memory } = renderer.info;
      const download = downloadTotal(readDownloads());
      return {
        ...frameMeter.read(),
        ...startTimer.read(),
        downloadBytes: download.bytes,
        downloadFiles: download.files,
        heapBytes: readHeapBytes(),
        drawCalls: render.calls,
        triangles: render.triangles,
        textures: memory.textures,
        geometries: memory.geometries,
        ...inputStats,
      };
    });
  };
}

/** The page itself and every file it has requested so far. */
function readDownloads(): DownloadEntry[] {
  return ["navigation", "resource"].flatMap(
    // Both types are resource timings, which the DOM's types do not say.
    (type) => performance.getEntriesByType(type) as PerformanceResourceTiming[],
  );
}

/** Undefined in Safari and Firefox: only Chromium has performance.memory. */
function readHeapBytes(): number | undefined {
  const { memory } = performance as Performance & {
    memory?: { usedJSHeapSize: number };
  };
  return memory?.usedJSHeapSize;
}
