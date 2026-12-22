// @vitest-environment happy-dom
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, it, vi } from "vitest";
import { buildManifest, collectAssets } from "../../tools/assets/assetList";
import { createAssetLoader } from "../assets/loader";
import { type Dialogue, parseDialogue } from "../rules/dialogue/dialogue";
import type { Lang } from "../rules/i18n/i18n";
import { Vec } from "../rules/geom/geom";
import { parseQuest } from "../rules/quest/definition";
import { createSession, type Session } from "../rules/session/session";
import { createTalkState } from "../rules/session/talkState";
import { createDialogueView } from "../ui/dialogueView";
import { createScreens } from "../ui/screens";
import { loadItemCatalog } from "./itemCatalog";
import { createTalker } from "./talk";
import { loadTalkContent } from "./talkContent";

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

const STILL = new Vec(0, 0);
const LEFT = new Vec(-1, 0);

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/**
 * A fresh game with the mayor's shipped conversation, and what the player sees
 * and does in it. The dialogues given here come on top of the mayor's. With a
 * session, the conversations are about that one, and it hears of every talk.
 */
async function startGame(
  lang: Lang,
  others: readonly Dialogue[] = [],
  session?: Session,
) {
  const { catalog, dialogues, quests } = await loadTalkContent(
    loader,
    ["mayor_owl"],
    lang,
  );
  const layer = document.createElement("div");
  document.body.append(layer);
  const screens = createScreens(layer);
  const t = (key: string) => catalog.t(key);
  const talker = createTalker({
    dialogues: new Map([
      ...dialogues,
      ...others.map((dialogue) => [dialogue.npc, dialogue] as const),
    ]),
    state: session ?? createTalkState(quests),
    onTalked: session?.talkTo,
    timeOfDay: () => "day",
    t,
    screens,
    view: createDialogueView({
      url: loader.url,
      t,
      onPress: () => talker.press(),
      onPick: (index) => talker.pick(index),
    }),
  });

  const textOf = (selector: string) =>
    layer.querySelector(selector)?.textContent;
  const buttons = () => [...layer.querySelectorAll("button")];

  function tick({ move = STILL, paw = false } = {}) {
    talker.update(1 / 60, { move, paw });
  }
  function tap() {
    layer
      .querySelector(".dialogue-text")
      ?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    tick();
  }

  return {
    talker,
    screens,
    buttons,
    tick,
    tap,
    name: () => textOf(".dialogue-name"),
    text: () => textOf(".dialogue-text"),
    portrait: () => layer.querySelector("img")?.getAttribute("src"),
    buttonTexts: () => buttons().map(({ textContent }) => textContent),
    /** Taps for the whole of the line that is typing, and reads it. */
    readLine() {
      tap();
      return textOf(".dialogue-text");
    },
  };
}

it.each<{
  lang: Lang;
  name: string;
  asleep: string;
  question: string;
  answers: string[];
  accepted: string;
}>([
  {
    lang: "en",
    name: "Mayor Owl",
    asleep: "Hoo... the Big Tree has fallen fast asleep.",
    question: "Four Glow Seeds can wake it up. Will you find them?",
    answers: ["Yes!", "Later"],
    accepted:
      "Hooray! Glow Seeds hide in deep, dark places, like the Glow Cave.",
  },
  {
    lang: "sv",
    name: "Borgmästare Uggla",
    asleep: "Hoo... det stora trädet har somnat.",
    question: "Fyra lysfrön kan väcka det. Vill du leta rätt på dem?",
    answers: ["Ja!", "Sen"],
    accepted:
      "Hurra! Lysfrön gömmer sig på djupa, mörka ställen, som i Lysgrottan.",
  },
])(
  "Mayor Owl asks for help with the Big Tree in a fresh game, in $lang",
  async ({ lang, name, asleep, question, answers, accepted }) => {
    const game = await startGame(lang);

    game.talker.talkTo("mayor_owl");
    expect(game.screens.isOpen()).toBe(true);
    expect(game.name()).toBe(name);
    expect(game.text()).toBe("");
    expect(game.readLine()).toBe(asleep);

    game.tap();
    expect(game.buttonTexts()).toEqual([]);
    expect(game.readLine()).toBe(question);
    expect(game.buttonTexts()).toEqual(answers);

    game.buttons()[0].click();
    game.tick();
    expect(game.readLine()).toBe(accepted);
    expect(game.portrait()).toMatch(/mayor_owl_happy\.png$/);

    game.tap();
    expect(game.screens.isOpen()).toBe(false);
  },
);

it("saying yes with the keys starts the quest, so the next talk is about the search", async () => {
  const game = await startGame("en");
  game.talker.talkTo("mayor_owl");
  // Each line takes one press to show it whole and one to move on.
  for (let presses = 0; presses < 3; presses++) {
    game.tick({ paw: true });
  }
  game.tick({ move: LEFT });
  game.tick({ paw: true });
  game.tick({ paw: true });
  game.tick({ paw: true });
  expect(game.screens.isOpen()).toBe(false);

  game.talker.talkTo("mayor_owl");

  expect(game.readLine()).toBe(
    "The Big Tree needs four Glow Seeds. Keep looking!",
  );
});

it("a tap beside the buttons does not pick the highlighted answer, but paw does", async () => {
  const game = await startGame("en");
  game.talker.talkTo("mayor_owl");
  for (let taps = 0; taps < 3; taps++) {
    game.tap();
  }
  game.tick({ move: LEFT });

  game.tap();
  expect(game.buttonTexts()).toEqual(["Yes!", "Later"]);

  game.tick({ paw: true });
  expect(game.buttonTexts()).toEqual([]);
  expect(game.readLine()).toContain("Hooray!");
});

it.each([
  { who: "without a dialogue", npc: "silent_snail" },
  { who: "with no node that holds", npc: "pip_mouse" },
])("a villager $who opens no box, with one warning", async ({ npc }) => {
  // Stands in for the browser's console, and keeps the test's output clean.
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const onlyAtNight = parseDialogue({
    npc: "pip_mouse",
    nodes: {
      start: {
        if: [{ time: "night" }],
        lines: [{ text: "pip.chat.1", face: "happy" }],
      },
    },
  });
  const { talker, screens } = await startGame("en", [onlyAtNight]);

  talker.talkTo(npc);

  expect(screens.isOpen()).toBe(false);
  expect(talker.speaker()).toBeUndefined();
  expect(warn.mock.calls).toEqual([[expect.stringContaining(`"${npc}"`)]]);
});

it("a tap and a picked answer each count once, also in the next conversation", async () => {
  const game = await startGame("en");
  game.talker.talkTo("mayor_owl");
  expect(game.readLine()).toBe("Hoo... the Big Tree has fallen fast asleep.");
  game.tick();
  expect(game.text()).toBe("Hoo... the Big Tree has fallen fast asleep.");
  game.tap();
  game.tap();
  game.buttons()[1].click(); // "Later", which ends the conversation
  game.tick();
  expect(game.screens.isOpen()).toBe(false);

  game.talker.talkTo("mayor_owl");
  game.tap();
  game.tap();
  game.tap();
  game.tick();

  expect(game.buttonTexts()).toEqual(["Yes!", "Later"]);
});

it("the camera has a speaker to look at only while a conversation is open", async () => {
  const { talker, tap } = await startGame("en");
  expect(talker.speaker()).toBeUndefined();

  talker.talkTo("mayor_owl");
  tap();
  expect(talker.speaker()).toBe("mayor_owl");

  tap();
  tap();
  talker.pick(1); // "Later" ends the conversation.
  talker.update(1 / 60, { move: STILL, paw: false });
  expect(talker.speaker()).toBeUndefined();
});

it("an answer that fails closes the box and is logged, and the game goes on", async () => {
  // Stands in for the browser's console, and keeps the test's output clean.
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const broken = parseDialogue({
    npc: "pip_mouse",
    nodes: {
      start: {
        if: [],
        lines: [{ text: "pip.chat.1", face: "happy" }],
        choices: [{ text: "ui.yes", do: [{ startQuest: "no_such_quest" }] }],
      },
    },
  });
  const { talker, screens, tick, tap, buttons } = await startGame("en", [
    broken,
  ]);
  talker.talkTo("pip_mouse");
  tap();

  buttons()[0].click();
  tick();

  expect(screens.isOpen()).toBe(false);
  expect(talker.speaker()).toBeUndefined();
  expect(String(logged.mock.calls[0][0])).toContain("no_such_quest");
});

it("a villager still says the hand-in lines of the quest that the talk finishes", async () => {
  const { dialogues, quests } = await loadTalkContent(
    loader,
    ["baker_badger"],
    "en",
  );
  const session = createSession(quests, await loadItemCatalog(loader), {
    quests: { berry_pie: { status: "active", step: 1 } },
  });
  const game = await startGame("en", [...dialogues.values()], session);

  game.talker.talkTo("baker_badger");

  expect(session.questStatus("berry_pie")).toBe("done");
  expect(session.itemCount("cookie")).toBe(1);
  expect(game.readLine()).toBe("Five berries! Just what I needed.");
  game.tap();
  expect(game.readLine()).toBe("Now the pie can go in the oven.");
});

it.each([
  { who: "without a dialogue", npc: "silent_snail" },
  { who: "with no node that holds", npc: "pip_mouse" },
])("talking to a villager $who counts as one talk", async ({ npc }) => {
  // Stands in for the browser's console, and keeps the test's output clean.
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const onlyAtNight = parseDialogue({
    npc: "pip_mouse",
    nodes: {
      start: {
        if: [{ time: "night" }],
        lines: [{ text: "pip.chat.1", face: "happy" }],
      },
    },
  });
  const talk = { type: "talk", npc };
  const session = createSession(
    [parseQuest({ id: "say_hello_twice", steps: [talk, talk] })],
    await loadItemCatalog(loader),
    { quests: { say_hello_twice: { status: "active" } } },
  );
  const { talker } = await startGame("en", [onlyAtNight], session);

  talker.talkTo(npc);
  expect(session.questStep("say_hello_twice")).toBe(1);

  talker.talkTo(npc);
  expect(session.questStatus("say_hello_twice")).toBe("done");
});
