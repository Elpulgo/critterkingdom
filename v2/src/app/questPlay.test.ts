// @vitest-environment happy-dom
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import { Vec } from "../rules/geom/geom";
import { type Commands, worldCommands } from "../rules/input/commands";
import type { Rng } from "../rules/random";
import { createSession } from "../rules/session/session";
import { parseMap } from "../rules/world/tilemap";
import { createDialogueView } from "../ui/dialogueView";
import { createScreens } from "../ui/screens";
import { createActors } from "./actors";
import { createCelebrator } from "./celebrate";
import { loadItemCatalog } from "./itemCatalog";
import { sessionItems } from "./sessionItems";
import { createTalker } from "./talk";
import { loadTalkContent } from "./talkContent";

const TICK = 1 / 60;

const repoFolder = join(fileURLToPath(import.meta.url), "../../../..");

const loader = createAssetLoader({
  manifest: buildManifest(collectAssets(join(repoFolder, "assets")), {
    hashed: false,
  }),
  baseUrl: `${repoFolder}/`,
  // Stands in for the network: the unhashed URLs are paths in the repository.
  fetch: async (file) => new Response(await readFile(file, "utf8")),
  // Stand in for the browser's image and audio decoding.
  decodeImage: async (content) => content,
  decodeAudio: async (content) => content,
  fallbacks: { image: new Blob(), audio: new ArrayBuffer() },
  strict: true,
});

/** Only the villagers and the confetti draw from it. */
const rng: Rng = () => 0.5;

/**
 * The meadow with its shipped files, connected as in main.ts, with the fox by
 * the bridge.
 */
async function startMeadow() {
  const map = parseMap(await loader.loadJson("maps/meadow.tmj"));
  const { catalog, dialogues, quests } = await loadTalkContent(
    loader,
    map.npcs.map(({ id }) => id),
    "en",
  );
  const itemCatalog = await loadItemCatalog(loader);
  const session = createSession(quests, itemCatalog);
  const layer = document.createElement("div");
  document.body.append(layer);
  const screens = createScreens(layer);
  const t = (key: string) => catalog.t(key);
  const talker = createTalker({
    dialogues,
    state: session,
    timeOfDay: () => "day",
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
    lang: "en",
    t,
    url: loader.url,
    rng,
    screens,
  });
  const actors = createActors(map, rng, {
    start: map.spawn("from_woods"),
    items: sessionItems(session, "meadow"),
  });

  /** Runs one tick in the order of the game loop in main.ts. */
  function tick(asked: Partial<Commands> = {}) {
    const all = {
      move: new Vec(0, 0),
      paw: false,
      backpack: false,
      ...asked,
    };
    const commands = worldCommands(all, screens.isOpen());
    talker.update(TICK, all);
    const talkTo = actors.update(TICK, commands);
    if (talkTo !== undefined && !celebrator.isOpen()) {
      talker.talkTo(talkTo);
    }
    celebrator.update(TICK, all);
  }

  return {
    session,
    screens,
    tick,
    planksShown: () =>
      actors.tapTargets
        .filter(({ id }) => id === "plank")
        .map(({ pos }) => pos),
    /** Taps the ground at the point, and gives the fox time to walk there. */
    walkTo(point: Vec) {
      tick({ pointer: { point } });
      for (let ticks = 0; ticks < 10 / TICK; ticks++) {
        tick();
      }
    },
    /** Taps the Beaver, and waits until the fox has walked there. */
    talkToBeaver() {
      const target = actors.tapTargets.find(
        ({ id }) => id === "beaver_woodcutter",
      );
      if (!target) {
        throw new Error("the Beaver is not on the map");
      }
      tick({ pointer: { point: target.pos, target } });
      for (let ticks = 0; ticks < 10 / TICK && !screens.isOpen(); ticks++) {
        tick();
      }
    },
    line() {
      // Shows the whole of the line that is typing.
      tick({ paw: true });
      return layer.querySelector(".dialogue-text")?.textContent;
    },
    /** The title of the quest whose celebration is open, if any. */
    celebrated: () => layer.querySelector(".celebration-title")?.textContent,
  };
}

it("Fix the Bridge is accepted at the Beaver, followed over the meadow, handed in and celebrated", async () => {
  const {
    session,
    screens,
    tick,
    planksShown,
    walkTo,
    talkToBeaver,
    line,
    celebrated,
  } = await startMeadow();
  expect(planksShown()).toEqual([]);

  talkToBeaver();
  line();
  tick({ paw: true });
  line();
  tick({ move: new Vec(-1, 0) }); // Highlights "Yes!".
  tick({ paw: true });
  line();
  tick({ paw: true });
  expect(screens.isOpen()).toBe(false);
  expect(session.questStatus("fix_bridge")).toBe("active");

  const planks = planksShown();
  expect(planks).toHaveLength(3);
  for (const [i, plank] of planks.entries()) {
    walkTo(plank);
    expect(session.itemCount("plank")).toBe(i + 1);
  }
  expect(planksShown()).toEqual([]);
  expect(session.questStep("fix_bridge")).toBe(1);

  talkToBeaver();
  expect(line()).toBe("Three planks! Just what I needed.");
  expect(session.questStatus("fix_bridge")).toBe("done");
  expect(session.itemCount("plank")).toBe(0);
  tick({ paw: true });
  line();
  expect(celebrated()).toBeUndefined();

  tick({ paw: true }); // Ends the conversation.
  expect(celebrated()).toBe("Fix the Bridge");
  for (let ticks = 0; ticks < 0.7 / TICK; ticks++) {
    tick();
  }
  expect(celebrated()).toBe("Fix the Bridge");
  tick({ paw: true });
  expect(screens.isOpen()).toBe(false);
});
