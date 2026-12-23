import type { Texture } from "three";
import type { AssetLoader, ProgressCallback } from "../assets/loader";
import { createTitleScene, type TitleScene } from "../render/title/titleScene";
import type { Drop } from "../rules/combat/drops";
import type { EnemyDef } from "../rules/combat/enemies";
import type { Species, TimeOfDay } from "../rules/critter/species";
import type { Catalog as ItemCatalog } from "../rules/inventory/catalog";
import type { Quest } from "../rules/quest/definition";
import {
  createSession,
  restoreSession,
  type Session,
} from "../rules/session/session";
import type { Title, TitleResult } from "../rules/title/title";
import { parseMap } from "../rules/world/tilemap";
import type { TitleViewOptions } from "../ui/titleView";
import { openSaving, type Saving, type SavingOptions } from "./save/saving";
import { DEFAULT_MAP } from "./settings";
import { loadStage, type Stage } from "./stage";

/** Loads the village and the rigs of the critters, and builds the title's scene. */
export async function loadTitleScene(
  loader: AssetLoader<unknown, unknown>,
): Promise<TitleScene> {
  const folder = "data/rigs";
  const [map, rigs] = await Promise.all([
    // Not with loadMap, which would make the title wait for the music too.
    loader.loadJson(`maps/${DEFAULT_MAP}.tmj`),
    Promise.all(
      loader.list(folder).map(async (path) => {
        const species = path.slice(`${folder}/`.length, -".json".length);
        return [species, await loader.loadJson(path)] as const;
      }),
    ),
  ]);
  return createTitleScene(parseMap(map), new Map(rigs));
}

/**
 * The critter to show in the title's scene: the selected one on the steps to a
 * new critter, and none on the first screen.
 */
export function previewOf({
  screen,
  species,
  coat,
}: Pick<Title, "screen" | "species" | "coat">):
  { readonly species: string; readonly coatId: string } | undefined {
  return screen === "home" || screen === "slots"
    ? undefined
    : { species, coatId: coat };
}

export interface TitleTapsOptions {
  /** Shows the screen that the title is on now. */
  show: (title: Title) => void;
  /** Shows this critter in the title's scene. */
  setPreview: (species: string, coatId: string) => void;
  /** Takes the title away at once, and starts the game that was chosen. */
  onStart: (result: TitleResult) => void;
}

/**
 * What the title's own buttons do, all but the gear to the settings: each tap
 * goes to the title, and then shows what it changed or starts the game.
 */
export function createTitleTaps(
  title: Title,
  { show, setPreview, onStart }: TitleTapsOptions,
): Omit<TitleViewOptions, "url" | "t" | "onSettings"> {
  function afterTap() {
    if (title.result) {
      onStart(title.result);
      return;
    }
    show(title);
    const preview = previewOf(title);
    if (preview) {
      setPreview(preview.species, preview.coatId);
    }
  }

  function onTap<Args extends unknown[]>(action: (...args: Args) => void) {
    return (...args: Args) => {
      action(...args);
      afterTap();
    };
  }

  return {
    onContinue: onTap(() => title.continue()),
    onSlot: onTap((number: number) => title.pickSlot(number)),
    onSpecies: onTap((id: string) => title.pickSpecies(id)),
    onColour: onTap((coatId: string) => title.pickColour(coatId)),
    onNext: onTap(() => title.next()),
    onName: onTap((name: string) => title.pickName(name)),
    onTypedName: onTap((text: string) => title.typeName(text)),
    onBack: onTap(() => title.back()),
  };
}

export interface OpenGameOptions extends Pick<
  SavingOptions,
  "store" | "mapOverride" | "storageManager" | "log"
> {
  readonly loader: AssetLoader<Texture, unknown>;
  /** Every quest of the game. */
  readonly quests: readonly Quest[];
  readonly itemCatalog: ItemCatalog;
  /** What the pots can leave, on every map. */
  readonly potDrops: readonly Drop[];
  /** Every species of critter in the game. */
  readonly species: readonly Species[];
  /** Every enemy that a map can have. */
  readonly enemies: readonly EnemyDef[];
  /** Hears how much of the map and its music has loaded, from 0 to 1. */
  readonly onProgress?: ProgressCallback;
  readonly timeOfDay?: () => TimeOfDay;
}

/** A game that is ready to be played. */
export interface OpenedGame {
  /** Says who the critter is and where it starts, and gets every later save. */
  readonly saving: Saving;
  /** The saved session or a new one; its save points mark the saving dirty. */
  readonly session: Session;
  /** What the first map is drawn with. */
  readonly stage: Stage;
}

/**
 * Opens saving on the slot chosen on the title, brings its session back and loads
 * the map it starts on. Without a choice it opens the slot that was played last,
 * or slot 1. Rejects when the map cannot be loaded.
 */
export async function openGame(
  {
    loader,
    quests,
    itemCatalog,
    potDrops,
    species,
    enemies,
    onProgress,
    timeOfDay,
    log = console.warn,
    ...savingOptions
  }: OpenGameOptions,
  choice?: TitleResult,
): Promise<OpenedGame> {
  choice?.saveErrors.forEach((error) => log(`title: ${error}`));

  const restore = (state: unknown) =>
    restoreSession(quests, itemCatalog, state, timeOfDay);
  const saving = openSaving({
    ...savingOptions,
    log,
    slot: choice?.slot,
    critter: choice?.critter,
    checkSession: restore,
  });
  const session = saving.start.session
    ? restore(saving.start.session)
    : createSession(quests, itemCatalog, {}, timeOfDay);
  session.setSpecies(species.map(({ id }) => id));
  saving.useSession(() => session.snapshot());
  session.onSavePoint(() => saving.markDirty());

  const stage = await loadStage(
    loader,
    saving.start.map,
    saving.critter,
    itemCatalog,
    potDrops,
    enemies,
    onProgress,
  );
  return { saving, session, stage };
}
