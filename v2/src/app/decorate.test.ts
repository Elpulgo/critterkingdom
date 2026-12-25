import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Texture } from "three";
import { expect, it } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import { createFollowCamera } from "../render/followCamera";
import { screenPoint } from "../render/screenPoint";
import { parseSpecies } from "../rules/critter/species";
import { Vec } from "../rules/geom/geom";
import type { Commands } from "../rules/input/commands";
import { MemoryStore, type Store, writeSave } from "../rules/save/store";
import type { StickerChoice } from "../rules/ui/stickerPicker";
import { toWorld } from "../rules/world/space";
import { createActors } from "./actors";
import { createDecorator } from "./decorate";
import { loadItemCatalog } from "./itemCatalog";
import { pickAt } from "./pick";
import { stickerIds } from "./stage";
import { openGame } from "./titleFlow";

const repoFolder = join(fileURLToPath(import.meta.url), "../../../..");

const loader = createAssetLoader({
  manifest: buildManifest(collectAssets(join(repoFolder, "assets")), {
    hashed: false,
  }),
  baseUrl: `${repoFolder}/`,
  // Stands in for the network: the unhashed URLs are paths in the repository.
  fetch: async (file) => new Response(await readFile(file)),
  // Stand in for the browser's image and audio decoding.
  decodeImage: async () => new Texture(),
  decodeAudio: async (content) => content,
  fallbacks: { image: new Texture(), audio: new ArrayBuffer() },
  strict: true,
});
const itemCatalog = await loadItemCatalog(loader);
const species = parseSpecies(await loader.loadJson("critters.json"));

const NO_COMMANDS: Commands = {
  move: new Vec(0, 0),
  paw: false,
  backpack: false,
};
const CANVAS = { width: 1024, height: 768 };

/** The middle one of three wall slots side by side in the house. */
const SLOT = { map: "house", objectId: 10 };
const SLOT_MIDDLE = new Vec(3.5, 1.5);
/** In front of the wall, below that slot. */
const BELOW_SLOT = new Vec(3.5, 2.75);

/** Opens the saved game of a player with the frog's sticker, in the house. */
async function openHouse(store: Store) {
  const { saving, session, stage } = await openGame({
    store,
    loader,
    quests: [],
    itemCatalog,
    potDrops: [],
    species,
    enemies: [],
    log: () => {},
  });
  const page = { open: false };
  const shown: { choices: readonly StickerChoice[]; current?: string }[] = [];
  const decorator = createDecorator({
    session,
    species,
    stickerIds: stickerIds(loader),
    lang: "en",
    t: (key) => key,
    // These two stand in for the page, which these tests do not need.
    screens: {
      show: () => (page.open = true),
      hide: () => (page.open = false),
      isOpen: () => page.open,
    },
    view: {
      element: {} as HTMLElement,
      show: (choices, current) => shown.push({ choices, current }),
    },
  });
  const actors = createActors(stage.map, () => 0.5, {
    start: saving.start.position,
    onWallSlot: (objectId) => decorator.open({ map: "house", objectId }),
  });
  const run = (commands: Partial<Commands>, ticks = 1) => {
    for (let i = 0; i < ticks; i++) {
      actors.update(1 / 60, { ...NO_COMMANDS, ...commands });
    }
  };
  const save = () =>
    saving.flush({ map: "house", position: actors.player.pos });
  return { session, stage, decorator, actors, shown, run, save };
}

function storeInHouse({ x, y }: Vec): Store {
  const store = new MemoryStore();
  const session = { inventory: { items: {}, stickers: ["frog"] } };
  const progress = { map: "house", x, y, session };
  writeSave(store, "slot1", {
    critter: { name: "Pip", species: "fox", colour: "orange" },
    preset: "",
    progress,
  });
  return store;
}

it("a sticker put on the house wall with paw is on the same slot after a save and a load, and so is an empty slot after a take-down", async () => {
  const store = storeInHouse(BELOW_SLOT);
  const first = await openHouse(store);

  first.run({ move: new Vec(0, -1) });
  first.run({ paw: true });
  expect(first.decorator.isOpen()).toBe(true);
  first.decorator.pick("frog");
  expect(first.decorator.isOpen()).toBe(false);
  first.save();

  const second = await openHouse(store);
  expect(second.session.decoration(SLOT)).toBe("frog");

  second.decorator.open(SLOT);
  expect(second.shown).toMatchObject([{ current: "frog" }]);
  second.decorator.pick("");
  second.save();

  const third = await openHouse(store);
  expect(third.session.decoration(SLOT)).toBeUndefined();
});

it("a tap on one of three slots side by side walks the critter to the wall and opens the picker for that slot", async () => {
  const { session, stage, decorator, actors, run } = await openHouse(
    // Straight below the slot, all three are about as near.
    storeInHouse(new Vec(3.5, 6.5)),
  );
  const { camera, ...follow } = createFollowCamera(stage.map);
  follow.resize(CANVAS.width, CANVAS.height);
  follow.setTarget(toWorld(actors.player.pos));
  follow.snap();
  follow.apply(0);
  const { width, height } = CANVAS;
  const tap = screenPoint(camera, toWorld(SLOT_MIDDLE), width, height)!;

  run({ pointer: pickAt(camera, tap.x, tap.y, CANVAS, actors.tapTargets) });
  expect(decorator.isOpen()).toBe(false);
  run({}, 120);
  expect(decorator.isOpen()).toBe(true);
  decorator.pick("frog");

  expect(session.decoration(SLOT)).toBe("frog");
});

it.each([
  {
    what: "the mark of an empty slot",
    before: "",
    pick: "frog",
    after: "frog",
  },
  { what: "the sticker on a slot", before: "frog", pick: "", after: undefined },
])(
  "a tap on $what, up on the raised wall, opens the picker for that slot",
  async ({ before, pick, after }) => {
    const { session, stage, decorator, actors, run } = await openHouse(
      storeInHouse(new Vec(3.5, 6.5)),
    );
    session.decorate(SLOT, before);
    stage.wallStickers.update((objectId) =>
      session.decoration({ map: "house", objectId }),
    );
    const { camera, ...follow } = createFollowCamera(stage.map);
    follow.resize(CANVAS.width, CANVAS.height);
    follow.setTarget(toWorld(actors.player.pos));
    follow.snap();
    follow.apply(0);
    const { width, height } = CANVAS;
    const drawn = stage.wallStickers.object.children.find(
      ({ position }) => position.x === SLOT_MIDDLE.x,
    )!;
    const tap = screenPoint(camera, drawn.position, width, height)!;

    run({ pointer: pickAt(camera, tap.x, tap.y, CANVAS, actors.tapTargets) });
    run({}, 120);

    expect(decorator.isOpen()).toBe(true);
    decorator.pick(pick);
    expect(session.decoration(SLOT)).toBe(after);
  },
);
