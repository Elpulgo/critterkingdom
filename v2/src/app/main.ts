import type { Texture } from "three";
import { createBrowserLoader } from "../assets/browserLoader";
import type { AssetLoader } from "../assets/loader";
import { createFollowCamera, type FollowCamera } from "../render/followCamera";
import { createRenderer, type Renderer } from "../render/renderer";
import { screenPoint } from "../render/screenPoint";
import type { TitleScene } from "../render/title/titleScene";
import { type Drop, parsePotDrops } from "../rules/combat/drops";
import {
  parseSpecies,
  type Species,
  type TimeOfDay,
} from "../rules/critter/species";
import type { Dialogue } from "../rules/dialogue/dialogue";
import { Vec } from "../rules/geom/geom";
import { type Atlas, createAtlas, type Here } from "../rules/guide/guide";
import { type Lang, t, use } from "../rules/i18n/i18n";
import { worldCommands } from "../rules/input/commands";
import type { Catalog as ItemCatalog } from "../rules/inventory/catalog";
import type { Quest } from "../rules/quest/definition";
import { readSettings as readDeviceSettings } from "../rules/save/settings";
import type { Store } from "../rules/save/store";
import { TICKS_PER_SECOND } from "../rules/tick";
import { Title, type TitleResult } from "../rules/title/title";
import type { Arrow } from "../rules/ui/arrow";
import {
  sameTrackerRows,
  type TrackerRow,
  trackerRows,
} from "../rules/ui/tracker";
import { toWorld } from "../rules/world/space";
import { createBackpackView } from "../ui/backpackView";
import { createDebugOverlay, type DebugStats } from "../ui/debugOverlay";
import { createDialogueView } from "../ui/dialogueView";
import { createFadeView } from "../ui/fadeView";
import { createHud } from "../ui/hud";
import { createJoystick } from "../ui/joystick";
import { createOverlay } from "../ui/overlay";
import { createPresetPickerView } from "../ui/presetPickerView";
import { createScreens } from "../ui/screens";
import { createSettingsView } from "../ui/settingsView";
import { createStartScreen } from "../ui/startScreen";
import { createStickerPickerView } from "../ui/stickerPickerView";
import { applyTheme, loadUiFont } from "../ui/theme";
import { createTitleView } from "../ui/titleView";
import "../ui/ui.css";
import {
  type ActorItems,
  type Actors,
  type ActorsOptions,
  createActors,
} from "./actors";
import { createBackpack } from "./backpack";
import { createCelebrator } from "./celebrate";
import { createDecorator } from "./decorate";
import { type DownloadEntry, downloadTotal } from "./downloadSize";
import { createFrameMeter } from "./frameMeter";
import { createGameLoop } from "./gameLoop";
import { guideArrow, guideTarget } from "./guideArrow";
import { guardCanvas } from "./input/gestures";
import { createInput } from "./input/input";
import { loadItemCatalog } from "./itemCatalog";
import { createLiveSettings, type LiveSettings } from "./liveSettings";
import { createPauseController } from "./pause";
import { pickAt } from "./pick";
import { createAgePreset } from "./preset";
import { openStore } from "./save/localStorageStore";
import type { Place } from "./save/saving";
import { sessionItems, sessionStickers } from "./sessionItems";
import {
  readMapOverride,
  readPreferenceOverrides,
  readSettings,
  type Settings,
  withoutLang,
} from "./settings";
import { createSettingsScreen, type SettingsScreen } from "./settingsScreen";
import { loadStage, type Stage, stickerIds } from "./stage";
import { startLanguage } from "./startLanguage";
import { createStartTimer } from "./startTimer";
import { createTalker } from "./talk";
import {
  loadCatalog,
  loadQuests,
  loadTalkContent,
  villagersWithDialogue,
} from "./talkContent";
import {
  createTitleTaps,
  loadTitleScene,
  openGame,
  type OpenedGame,
} from "./titleFlow";
import { createTravel } from "./travel";

const TICK_SECONDS = 1 / TICKS_PER_SECOND;

/** A longer frame slows the game down instead of making it catch up. */
const MAX_FRAME_SECONDS = 0.1;

/** Nothing can hurt the critter yet, so it keeps the petals it starts with. */
const PETALS = { petals: 3, maxPetals: 3 };

/** More files than the whole game has. */
const MAX_COUNTED_DOWNLOADS = 2000;

/** There is no night yet. */
const timeOfDay = (): TimeOfDay => "day";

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
  const store = openStore(() => window.localStorage);
  // An error is left to the title or openSaving: each reads the same settings,
  // and the error is logged then.
  const { settings: deviceSettings } = readDeviceSettings(store);
  const lang = startLanguage(settings.lang, deviceSettings.lang);
  const loader = await createBrowserLoader();
  applyTheme(overlay.root, loader.url);
  void loadUiFont(loader.url);
  // Before everything else, because the title and the start button have texts.
  use(await loadCatalog(loader, lang));

  const liveSettings = createLiveSettings({
    store,
    overrides: readPreferenceOverrides(window.location.search),
  });
  const site: Site = { store, loader, settings, liveSettings, lang };
  if (settings.title) {
    await startWithTitle(site);
  } else {
    await startWithButton(site);
  }
} catch (error) {
  screens.hide();
  showError(error);
}

/** What the page has before a game is chosen. */
interface Site {
  readonly store: Store;
  readonly loader: AssetLoader<Texture, unknown>;
  readonly settings: Settings;
  /**
   * The joystick and the pixel ratio cap to play with, among others. Those in
   * settings are only what the URL says.
   */
  readonly liveSettings: LiveSettings;
  /** The language of what the session and the item catalog name. */
  readonly lang: Lang;
}

/** What is loaded once, for every map and whichever slot is played. */
interface GameContent {
  readonly quests: readonly Quest[];
  readonly itemCatalog: ItemCatalog;
  /** Those of the villagers on every map. */
  readonly dialogues: ReadonlyMap<string, Dialogue>;
  /** What the pots can leave, on every map. */
  readonly potDrops: readonly Drop[];
  /** Every species of critter, whose stickers can hang on a wall. */
  readonly species: readonly Species[];
}

/** Shows the title over its scene, and plays the game that is chosen on it. */
async function startWithTitle(site: Site) {
  const { store, loader, liveSettings } = site;
  const [content, titleScene] = await Promise.all([
    loadContent(site),
    loadTitleScene(loader),
  ]);
  const renderer = createGameRenderer(liveSettings);
  const stopScene = playTitleScene(renderer, titleScene);

  const title = new Title(store);
  if (title.settingsError !== undefined) {
    console.warn(`device settings: ${title.settingsError}; using the defaults`);
  }
  const settingsScreen = openableSettings(site, {
    leave: () => screens.show(view),
  });
  const view = createTitleView({
    url: loader.url,
    t,
    onSettings: settingsScreen.open,
    ...createTitleTaps(title, {
      show: (title) => view.show(title),
      setPreview: titleScene.setPreview,
      onStart(result) {
        startTimer.pressed(performance.now());
        screens.hide();
        // Its last picture stays on the canvas until the game draws.
        stopScene();
        titleScene.dispose();
        openChosenGame(site, content, result)
          .then((game) => playGame({ ...site, ...content, ...game, renderer }))
          .catch(showError);
      },
    }),
  });
  view.show(title);
  screens.show(view);
  startTimer.ready(performance.now());
}

/** The settings screen of this page, for a gear to open. */
function openableSettings(
  {
    store,
    loader,
    liveSettings,
    lang,
  }: Pick<Site, "store" | "loader" | "liveSettings" | "lang">,
  game: { leave: () => void; saveGame?: () => void },
): SettingsScreen {
  const settingsScreen = createSettingsScreen({
    store,
    liveSettings,
    lang,
    screens,
    view: createSettingsView({
      url: loader.url,
      t,
      lang,
      onChange: (next) => settingsScreen.change(next),
      onLang: (chosen) => settingsScreen.chooseLang(chosen),
      onClose: () => settingsScreen.close(),
    }),
    reload: reloadPage,
    ...game,
  });
  return settingsScreen;
}

/** Starts the page again, in the language of the device settings. */
function reloadPage() {
  const { href } = window.location;
  const next = withoutLang(href);
  if (next === href) {
    window.location.reload();
  } else {
    window.location.replace(next);
  }
}

/** Shows the start button, and plays the slot that was played last. */
async function startWithButton(site: Site) {
  const startScreen = createStartScreen({
    label: t("ui.title.continue"),
    // Uses what is loaded below: the button cannot be pressed before setReady.
    onStart() {
      startTimer.pressed(performance.now());
      screens.hide();
      try {
        const renderer = createGameRenderer(site.liveSettings);
        playGame({ ...site, ...content, ...game, renderer });
      } catch (error) {
        showError(error);
      }
    },
  });
  screens.show(startScreen);

  const content = await loadContent(site);
  const game = await openChosenGame(site, content);
  startScreen.setReady();
  startTimer.ready(performance.now());
}

/**
 * Loads what the whole game needs, not only the first map, before a slot is
 * opened: whether its session can be played on depends on it.
 */
async function loadContent({ loader, lang }: Site): Promise<GameContent> {
  const [quests, itemCatalog, { dialogues }, potDrops, species] =
    await Promise.all([
      loadQuests(loader),
      loadItemCatalog(loader),
      loadTalkContent(loader, villagersWithDialogue(loader), lang),
      loader.loadJson("data/pots.json").then(parsePotDrops),
      loader.loadJson("critters.json").then(parseSpecies),
    ]);
  return { quests, itemCatalog, dialogues, potDrops, species };
}

/** Opens the game chosen on the title, or else the one played last. */
function openChosenGame(
  { store, loader }: Site,
  { quests, itemCatalog, potDrops }: GameContent,
  choice?: TitleResult,
): Promise<OpenedGame> {
  return openGame(
    {
      store,
      loader,
      quests,
      itemCatalog,
      potDrops,
      timeOfDay,
      mapOverride: readMapOverride(window.location.search),
      // Browsers leave it out on a page that is served without https.
      storageManager: navigator.storage,
    },
    choice,
  );
}

/** Sets up drawing to the page's canvas, for the title and every map. */
function createGameRenderer(liveSettings: LiveSettings): Renderer {
  const { maxPixelRatio } = liveSettings.current();
  const renderer = createRenderer(canvas, { maxPixelRatio });
  liveSettings.attach(renderer);
  renderer.enableStaticShadows();
  return renderer;
}

/** Draws the title's scene on every frame, until the result is called. */
function playTitleScene(renderer: Renderer, titleScene: TitleScene) {
  function fitToWindow() {
    const { innerWidth, innerHeight, devicePixelRatio } = window;
    renderer.resize(innerWidth, innerHeight, devicePixelRatio);
    titleScene.resize(innerWidth, innerHeight);
  }
  fitToWindow();
  window.addEventListener("resize", fitToWindow);
  renderer.renderShadowsNextFrame();

  const loop = createGameLoop({
    stepSeconds: TICK_SECONDS,
    maxFrameSeconds: MAX_FRAME_SECONDS,
    update: () => titleScene.update(TICK_SECONDS),
    render: () => renderer.render(titleScene.scene, titleScene.camera),
    requestFrame: requestAnimationFrame,
    cancelFrame: cancelAnimationFrame,
  });
  loop.start();

  return () => {
    loop.stop();
    window.removeEventListener("resize", fitToWindow);
  };
}

function showError(error: unknown) {
  console.error(error);
  const message = document.createElement("p");
  message.setAttribute("role", "alert");
  message.textContent = error instanceof Error ? error.message : String(error);
  document.body.append(message);
}

/** What is played; the game loads the stages of the next maps itself. */
interface Game extends Site, GameContent, OpenedGame {
  readonly renderer: Renderer;
}

/** The stay on one map, with everything that is made anew for each map. */
interface Visit {
  readonly mapName: string;
  readonly stage: Stage;
  readonly items: ActorItems;
  /** Which sticker is on the wall slot with this object id. */
  readonly stickerOn: (objectId: number) => string | undefined;
  readonly actors: Actors;
  /** Fits the window, and looks at the critter from the start. */
  readonly followCamera: FollowCamera;
  readonly atlas: Atlas;
  /** Where the guide arrow leads from. */
  readonly here: Here;
}

/**
 * Draws the critter's map on the canvas and starts the game loop, which also
 * takes the critter to other maps.
 */
function playGame({
  renderer,
  stage: firstStage,
  session,
  saving,
  dialogues,
  itemCatalog,
  potDrops,
  species,
  store,
  loader,
  settings,
  liveSettings,
  lang,
}: Game) {
  /** Puts the critter and the villagers on the map with this name. */
  function visitMap(
    mapName: string,
    stage: Stage,
    arrival: Pick<ActorsOptions, "start" | "entrance" | "awaitRelease">,
  ): Visit {
    const { map } = stage;
    const items = sessionItems(session, mapName);
    const actors = createActors(map, Math.random, {
      ...arrival,
      demoWalk: settings.demoWalk,
      items,
      potDrops,
      onWallSlot: (objectId) => decorator.open({ map: mapName, objectId }),
    });
    // The critter comes first.
    stage.models[0].setHat(session.hat());

    const followCamera = createFollowCamera(map);
    followCamera.resize(window.innerWidth, window.innerHeight);
    followCamera.setTarget(toWorld(actors.player.pos));
    followCamera.snap();

    // Only this map, so the arrow does not lead to other maps yet.
    const { npcs, items: spawns, warps } = map;
    const atlas = createAtlas([{ name: mapName, npcs, items: spawns, warps }]);
    const here: Here = {
      map: mapName,
      get player() {
        return actors.player.pos;
      },
      npcPos: (id) =>
        actors.tapTargets.find(
          (target) => target.kind === "villager" && target.id === id,
        )?.pos,
      itemShown: (_map, spawn) => items.shown(spawn),
    };
    return {
      mapName,
      stage,
      items,
      stickerOn: sessionStickers(session, mapName),
      actors,
      followCamera,
      atlas,
      here,
    };
  }

  /** The map that the critter is on now. */
  let visit = visitMap(saving.start.map, firstStage, {
    start: saving.start.position,
  });
  renderer.renderShadowsNextFrame();
  const whereabouts = (): Place => ({
    map: visit.mapName,
    position: visit.actors.player.pos,
  });

  function fitToWindow() {
    const { innerWidth, innerHeight, devicePixelRatio } = window;
    renderer.resize(innerWidth, innerHeight, devicePixelRatio);
    visit.followCamera.resize(innerWidth, innerHeight);
  }
  fitToWindow();

  const travel = createTravel<Stage>({
    load: (mapName) =>
      loadStage(loader, mapName, saving.critter, itemCatalog, potDrops),
    enter(stage, mapName, spawn) {
      const left = visit;
      visit = visitMap(mapName, stage, { entrance: spawn, awaitRelease: true });
      left.stage.dispose();
      renderer.renderShadowsNextFrame();
    },
    onArrived(mapName) {
      session.enterArea(mapName);
      saving.markDirty();
    },
    // Nothing plays music yet; #143 does.
    setMusic() {},
    onError: stopWithError,
  });
  const fade = createFadeView();
  // Under the HUD, which stays in sight.
  overlay.root.prepend(fade.element);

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
    lang,
    t,
    url: loader.url,
    rng: Math.random,
    screens,
  });
  const backpack = createBackpack({
    session,
    catalog: itemCatalog,
    lang,
    t,
    screens,
    view: createBackpackView({
      url: loader.url,
      t,
      onTile: (id) => backpack.tap(id),
      onClose: () => backpack.close(),
    }),
    // The critter comes first.
    onHat: (id) => visit.stage.models[0].setHat(id),
  });
  const decorator = createDecorator({
    session,
    species,
    stickerIds: stickerIds(loader),
    lang,
    t,
    screens,
    view: createStickerPickerView({
      url: loader.url,
      t,
      onPick: (id) => decorator.pick(id),
      onClose: () => decorator.close(),
    }),
  });
  const settingsScreen = openableSettings(
    { store, loader, liveSettings, lang },
    {
      leave: screens.hide,
      saveGame: () => saving.saveNow(whereabouts()),
    },
  );
  /** Whom the camera looks at: the villager who talks, otherwise the critter. */
  function cameraSubject() {
    const { actors } = visit;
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
      const { followCamera, actors } = visit;
      const size = { width: canvas.clientWidth, height: canvas.clientHeight };
      return pickAt(followCamera.camera, x, y, size, actors.tapTargets);
    },
    // Conversations and celebrations are played with the game's keys too, unlike
    // other screens.
    worldHasInput: () =>
      !screens.isOpen() ||
      talker.speaker() !== undefined ||
      celebrator.isOpen(),
  });
  // The sound (#143) and the enemies (#137) are not there yet to be attached.
  liveSettings.attach(input);
  const hud = createHud({
    url: loader.url,
    t,
    onPaw: () => input.press("paw"),
    onBackpack: () => input.press("backpack"),
    onSettings() {
      // The Tab key reaches the gear behind an open screen too.
      if (!screens.isOpen()) {
        settingsScreen.open();
      }
    },
  });
  hud.update(PETALS);
  overlay.hud.append(hud.element);
  // Also reports the size once at the start, before the first frame is shown.
  new ResizeObserver(([{ contentRect }]) => hud.resize(contentRect)).observe(
    overlay.root,
  );

  const agePreset = createAgePreset({
    option: settings.preset,
    arrow: settings.guideArrow,
    saving,
    liveSettings,
    screens,
    picker: createPresetPickerView({
      url: loader.url,
      t,
      onPick: (preset) => agePreset.pick(preset),
    }),
  });
  // Before the first tick, so that the world waits for the answer.
  agePreset.start();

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

  /**
   * The arrow to the goal of the top quest in the tracker. There is none while a
   * screen is open. Call it after placing the camera.
   */
  function arrowToGoal(): Arrow | undefined {
    if (!agePreset.showsArrow() || screens.isOpen()) {
      return undefined;
    }
    const { stage, actors, followCamera, atlas, here } = visit;
    const target = guideTarget(atlas, session.questEntries(), here);
    return (
      target &&
      guideArrow(target, {
        map: stage.map,
        critter: actors.player.pos,
        camera: followCamera.camera,
        canvas: { width: canvas.clientWidth, height: canvas.clientHeight },
        overlay: overlay.root.getBoundingClientRect(),
        maxPetals: PETALS.maxPetals,
        questCount: shownQuests.length,
      })
    );
  }

  // Always on the page: it is hidden unless a finger steers with it.
  const joystick = createJoystick();
  document.body.append(joystick.element);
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
    const { stage, actors, followCamera } = visit;
    const target = screens.isOpen() ? undefined : actors.pawTarget();
    if (!target) {
      return undefined;
    }
    // The critter comes before the villagers.
    const model = stage.models[actors.tapTargets.indexOf(target) + 1];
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
    const { stage, items, stickerOn, actors, followCamera } = visit;
    // Placed first, because the bubble and the arrow show where the camera sees
    // them now.
    followCamera.apply(drawnAlpha);
    actors.states(drawnAlpha).forEach((state, i) =>
      stage.models[i].update({
        ...state,
        face: "default",
        lift: 0,
        dtSeconds: undrawnSeconds,
      }),
    );
    stage.itemSprites.update(items.shown, actors.leftByPot, undrawnSeconds);
    stage.wallStickers.update(stickerOn);
    undrawnSeconds = 0;
    if (stage.showPots(actors.potStands)) {
      renderer.renderShadowsNextFrame();
    }
    showQuests();
    // Both are worked out before either is shown: a change to the page between
    // them would make the browser lay it out twice.
    const head = pawTargetHead();
    const arrow = arrowToGoal();
    hud.showBubble(head);
    hud.showArrow(arrow);
    fade.show(travel.opacity());
    renderer.render(stage.scene, followCamera.camera);
    startTimer.firstFrame(performance.now());
    joystick.update(input.pad());
  }

  const gameLoop = createGameLoop({
    stepSeconds: TICK_SECONDS,
    maxFrameSeconds: MAX_FRAME_SECONDS,
    update() {
      if (failed) {
        // The frame in which the game stopped can have more ticks to run.
        return;
      }
      // Read on every tick, so that no press waits for a screen to close.
      const asked = input.read();
      if (agePreset.isAsking()) {
        return;
      }
      // Before the talker and the celebrator: the press that closes a screen is
      // not for the world too.
      const commands = worldCommands(
        asked,
        screens.isOpen() || travel.underWay(),
      );
      inputStats.move = commands.move;
      inputStats.pawPresses += Number(commands.paw);
      inputStats.backpackPresses += Number(commands.backpack);

      // Before the actors: the press that starts a conversation does not skip
      // its first line.
      talker.update(TICK_SECONDS, asked);
      const talkTo = visit.actors.update(TICK_SECONDS, commands);
      // A walk to a villager can end behind these screens, but no conversation
      // opens over them.
      const covered =
        celebrator.isOpen() ||
        backpack.isOpen() ||
        settingsScreen.isOpen() ||
        decorator.isOpen();
      if (talkTo !== undefined && !covered) {
        talker.talkTo(talkTo);
      }
      try {
        const { stage, actors } = visit;
        travel.update(TICK_SECONDS, stage.map, actors.player.pos);
      } catch (error) {
        stopWithError(error);
        return;
      }
      if (travel.underWay()) {
        // Without commands it would still finish the walk that a tap began.
        visit.actors.player.walkAlong([]);
      }
      // After everything that can complete a quest or close a screen.
      celebrator.update(TICK_SECONDS, asked);
      // Last, so that it opens over neither a conversation nor a celebration.
      backpack.update(commands.backpack);
      undrawnSeconds += TICK_SECONDS;
      visit.followCamera.setTarget(toWorld(cameraSubject().pos));
      visit.followCamera.update(TICK_SECONDS);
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
  const stopPausing = createPauseController({
    page: { document, window },
    isHidden: () => document.hidden,
    targets: [{ pause: () => gameLoop.stop(), resume: () => gameLoop.start() }],
  });

  let failed = false;
  /** Ends the game for good, also when the page gets the focus again. */
  function stopWithError(error: unknown) {
    failed = true;
    stopPausing();
    gameLoop.stop();
    showError(error);
  }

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
      visit.stage.dispose();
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
