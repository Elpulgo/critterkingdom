import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import { createFollowCamera } from "../render/followCamera";
import { Rect, Vec } from "../rules/geom/geom";
import { createAtlas } from "../rules/guide/guide";
import { parseCatalog } from "../rules/inventory/catalog";
import { parseQuest } from "../rules/quest/definition";
import { createSession } from "../rules/session/session";
import { toWorld } from "../rules/world/space";
import { parseMap } from "../rules/world/tilemap";
import { createActors } from "./actors";
import { loadAtlas } from "./atlas";
import { type ArrowView, guideArrow, guideTarget, hereOn } from "./guideArrow";
import { sessionItems } from "./sessionItems";

const assets = new URL("../../../assets/", import.meta.url);

/** Reads one of the game's own files, such as "data/items.json". */
function shipped(name: string): unknown {
  return JSON.parse(readFileSync(new URL(name, assets), "utf8"));
}

/** 40 columns by 30 rows. */
const meadow = parseMap(shipped("maps/meadow.tmj"));

describe("the goal of the arrow on the meadow", () => {
  const quests = ["fix_bridge", "sleepy_tree"].map((id) =>
    parseQuest(shipped(`data/quests/${id}.json`)),
  );

  /** A new playthrough with the fox on the meadow at start. */
  function play(start: Vec) {
    const catalog = parseCatalog(shipped("data/items.json"));
    const session = createSession(quests, catalog);
    const items = sessionItems(session, "meadow");
    const actors = createActors(meadow, () => 0.25, { start, items });
    const { npcs, items: spawns, warps } = meadow;
    const atlas = createAtlas([{ name: "meadow", npcs, items: spawns, warps }]);
    const beaver = () =>
      actors.tapTargets.find(({ id }) => id === "beaver_woodcutter")?.pos;
    return {
      session,
      actors,
      beaver,
      /** Picks up the plank that lies here. */
      pickPlank(pos: Vec) {
        const plank = spawns.find((spawn) => spawn.pos.sub(pos).isZero());
        if (!plank) {
          throw new Error(`no item lies at ${pos.x}, ${pos.y}`);
        }
        items.pick(plank);
      },
      goal: () =>
        guideTarget(
          atlas,
          session.questEntries(),
          hereOn("meadow", session, items, actors),
        ),
    };
  }

  it("is the nearest plank still lying there, and the Beaver once all are picked", () => {
    const { session, actors, beaver, pickPlank, goal } = play(
      new Vec(20.5, 16),
    );
    expect(goal()).toBeUndefined();

    session.startQuest("fix_bridge");
    for (const plank of [
      new Vec(29.5, 6.5),
      new Vec(27.5, 2.5),
      new Vec(36.5, 5.5),
    ]) {
      expect(goal()).toEqual(plank);
      pickPlank(plank);
    }

    const spawn = beaver();
    expect(goal()).toEqual(spawn);
    // Long enough for the Beaver to wander off.
    for (let ticks = 0; ticks < 600; ticks++) {
      actors.update(1 / 60, {
        move: new Vec(0, 0),
        paw: false,
        backpack: false,
      });
    }
    expect(beaver()).not.toEqual(spawn);
    expect(goal()).toEqual(beaver());
  });

  it("is only ever that of the top quest in the tracker", () => {
    const { session, goal } = play(new Vec(20.5, 16));
    session.startQuest("fix_bridge");

    // A main quest, and so on top. Its glow seeds are not on the meadow.
    session.startQuest("sleepy_tree");

    expect(goal()).toBeUndefined();
  });
});

describe("a goal on another map", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** The middle of the warp from the village to the meadow. */
  const pathToMeadow = new Vec(38.5, 16);

  /** A loader of the real assets, but for the broken file. */
  function createLoader(broken?: string) {
    const repoFolder = join(fileURLToPath(import.meta.url), "../../../..");
    return createAssetLoader({
      manifest: buildManifest(collectAssets(join(repoFolder, "assets")), {
        hashed: false,
      }),
      baseUrl: `${repoFolder}/`,
      // Stands in for the network: the unhashed URLs are paths in the repository.
      fetch: async (file) =>
        broken && file.endsWith(broken)
          ? new Response("", { status: 404 })
          : new Response(await readFile(file)),
      // Stand in for the browser's image and audio decoding.
      decodeImage: async (content) => content,
      decodeAudio: async (content) => content,
      fallbacks: { image: new Blob(), audio: new ArrayBuffer() },
      strict: true,
    });
  }

  /** A game with the fox in the village and this quest just accepted. */
  async function playInVillage(quest: object, broken?: string) {
    const atlas = await loadAtlas(createLoader(broken));
    const definition = parseQuest(quest);
    const catalog = parseCatalog(shipped("data/items.json"));
    const session = createSession([definition], catalog);
    session.startQuest(definition.id);
    const items = sessionItems(session, "village");
    const village = parseMap(shipped("maps/village.tmj"));
    const actors = createActors(village, () => 0.25, { items });
    const here = hereOn("village", session, items, actors);
    return {
      session,
      goal: () => guideTarget(atlas, session.questEntries(), here),
    };
  }

  const berryPie = shipped("data/quests/berry_pie.json") as object;

  it("is reached by the path to the meadow with Berry Pie active in the village", async () => {
    const { goal } = await playInVillage(berryPie);

    expect(goal()).toEqual(pathToMeadow);
  });

  it("is no item that was already picked up there", async () => {
    // One plank more than the meadow has, so that the step goes on without any.
    const { session, goal } = await playInVillage({
      id: "fix_bridge",
      steps: [{ type: "collect", item: "plank", count: 4 }],
    });
    expect(goal()).toEqual(pathToMeadow);

    for (const objectId of [175, 176, 177]) {
      session.collect({ map: "meadow", objectId }, "plank");
    }

    expect(goal()).toBeUndefined();
  });

  it("is still found when a map that is not on the way cannot be loaded", async () => {
    // Stands in for the browser's console.
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const { goal } = await playInVillage(berryPie, "house.tmj");

    expect(goal()).toEqual(pathToMeadow);
    expect(warn.mock.calls.flat().join(" ")).toContain("maps/house.tmj");
  });
});

describe("the arrow on the screen", () => {
  /** The arrow to target when the camera looks at the critter. */
  function arrowTo(target: Vec, view: Partial<ArrowView> = {}) {
    const {
      critter = new Vec(20, 10),
      canvas = { width: 1024, height: 768 },
      questCount = 1,
    } = view;
    const follow = createFollowCamera(meadow);
    follow.resize(canvas.width, canvas.height);
    follow.setTarget(toWorld(critter));
    follow.snap();
    follow.apply(0);
    return guideArrow(target, {
      map: meadow,
      critter,
      camera: follow.camera,
      canvas,
      overlay: view.overlay ?? { left: 0, top: 0, ...canvas },
      maxPetals: 3,
      questCount,
      bossStars: view.bossStars,
    });
  }

  it("hovers over a target in the picture, also beside a notch", () => {
    // The camera looks at the target, so it shows at 512, 384 of the canvas.
    const target = new Vec(20, 10);
    const overlay = { left: 40, top: 10, width: 984, height: 758 };

    const { pos, angle, over } = arrowTo(target, { overlay });

    expect(over).toBe(true);
    expect(angle).toBeCloseTo(Math.PI / 2, 9);
    expect(pos.x).toBeCloseTo(472, 6);
    expect(pos.y).toBeCloseTo(326, 6);
  });

  // The camera stands less than 8 rows below the critter and looks down at 50°,
  // so what is 19 rows below the critter is behind it.
  it.each([
    { name: "down", target: new Vec(20, 29.5), x: 512, angle: Math.PI / 2 },
    {
      // 336 down to the edge, and as far to the left.
      name: "down and left",
      target: new Vec(0.5, 29.5),
      x: 176,
      angle: (Math.PI * 3) / 4,
    },
  ])(
    "sits on the edge towards a target behind the camera, $name from the critter",
    ({ target, x, angle: wanted }) => {
      const { pos, angle, over } = arrowTo(target);

      expect(over).toBe(false);
      expect(angle).toBeCloseTo(wanted, 3);
      expect(pos.x).toBeCloseTo(x, 0);
      expect(pos.y).toBeCloseTo(720, 6);
    },
  );

  it.each([
    {
      canvas: { width: 320, height: 568 },
      tracker: new Rect(new Vec(12, 52), new Vec(236, 260)),
      backpack: new Rect(new Vec(244, 12), new Vec(308, 76)),
      settings: new Rect(new Vec(244, 84), new Vec(308, 148)),
      paw: new Rect(new Vec(196, 444), new Vec(292, 540)),
    },
    {
      canvas: { width: 568, height: 320 },
      tracker: new Rect(new Vec(12, 52), new Vec(252, 260)),
      backpack: new Rect(new Vec(492, 12), new Vec(556, 76)),
      settings: new Rect(new Vec(492, 84), new Vec(556, 148)),
      paw: new Rect(new Vec(444, 196), new Vec(540, 292)),
    },
    {
      canvas: { width: 1024, height: 768 },
      tracker: new Rect(new Vec(12, 52), new Vec(252, 260)),
      backpack: new Rect(new Vec(948, 12), new Vec(1012, 76)),
      settings: new Rect(new Vec(948, 84), new Vec(1012, 148)),
      paw: new Rect(new Vec(900, 644), new Vec(996, 740)),
    },
  ])(
    "is never under the HUD with three quests on a screen of $canvas.width by $canvas.height",
    ({ canvas, tracker, backpack, settings, paw }) => {
      const petals = new Rect(new Vec(12, 12), new Vec(116, 44));
      const hud = { petals, tracker, backpack, settings, paw };
      const critter = new Vec(20, 16);

      const covered: string[] = [];
      for (let col = 0; col < 40; col++) {
        for (let row = 0; row < 30; row++) {
          const target = new Vec(col + 0.5, row + 0.5);
          const { pos } = arrowTo(target, { critter, canvas, questCount: 3 });
          for (const [part, rect] of Object.entries(hud)) {
            // The arrow reaches 30 from its centre.
            const reach = rect.inset(-29.999);
            if (reach.contains(pos)) {
              covered.push(`${part} at ${pos.x}, ${pos.y}`);
            }
          }
        }
      }

      expect(covered).toEqual([]);
    },
  );

  it.each([
    {
      canvas: { width: 320, height: 568 },
      // Under the petals, with the tracker under them.
      stars: new Rect(new Vec(84, 52), new Vec(236, 80)),
      tracker: new Rect(new Vec(12, 88), new Vec(236, 296)),
    },
    {
      canvas: { width: 568, height: 320 },
      stars: new Rect(new Vec(208, 12), new Vec(360, 40)),
      tracker: new Rect(new Vec(12, 52), new Vec(252, 260)),
    },
    {
      canvas: { width: 768, height: 1024 },
      stars: new Rect(new Vec(308, 12), new Vec(460, 40)),
      tracker: new Rect(new Vec(12, 52), new Vec(252, 260)),
    },
  ])(
    "is never under a boss's stars or the tracker on a screen of $canvas.width by $canvas.height",
    ({ canvas, stars, tracker }) => {
      const covered: string[] = [];
      for (let col = 0; col < 40; col++) {
        for (let row = 0; row < 30; row++) {
          const { pos } = arrowTo(new Vec(col + 0.5, row + 0.5), {
            critter: new Vec(20, 16),
            canvas,
            questCount: 3,
            bossStars: 5,
          });
          for (const [part, rect] of Object.entries({ stars, tracker })) {
            // The arrow reaches 30 from its centre.
            if (rect.inset(-29.999).contains(pos)) {
              covered.push(`${part} at ${pos.x}, ${pos.y}`);
            }
          }
        }
      }

      expect(covered).toEqual([]);
    },
  );
});
