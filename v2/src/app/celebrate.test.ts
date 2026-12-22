// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { AssetError } from "../assets/assetError";
import { parseDialogue } from "../rules/dialogue/dialogue";
import { Vec } from "../rules/geom/geom";
import { parseCatalog } from "../rules/inventory/catalog";
import { parseQuest, type Quest } from "../rules/quest/definition";
import { seededRng } from "../rules/random";
import { createSession } from "../rules/session/session";
import { createDialogueView } from "../ui/dialogueView";
import { createScreens } from "../ui/screens";
import { createCelebrator } from "./celebrate";
import { createTalker } from "./talk";

const TICK = 1 / 60;
const STILL = new Vec(0, 0);

const items = parseCatalog([]);

/** Every string-table key is shown as itself. */
const t = (key: string) => key;

/** Every picture is there, but those of a villager called nobody. */
function url(path: string): string {
  if (path.includes("nobody")) {
    throw new AssetError(path, undefined, "is not in the asset manifest");
  }
  return path;
}

const owlSaysThanks = parseDialogue({
  npc: "mayor_owl",
  nodes: {
    start: { if: [], lines: [{ text: "owl.thanks", face: "happy" }] },
  },
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/** A quest that the next talk with the mayor finishes. */
function askTheMayor(id: string, giver = "mayor_owl"): Quest {
  return parseQuest({
    id,
    giver,
    title: { en: `Title of ${id}`, sv: "" },
    steps: [{ type: "talk", npc: "mayor_owl" }],
  });
}

/**
 * A game in which the quests are active, and what the player does and sees in
 * it. The mayor has one line to say, unless he is silent.
 */
function startGame(quests: readonly Quest[], { silent = false } = {}) {
  const session = createSession(quests, items, {
    quests: Object.fromEntries(
      quests.map(({ id }) => [id, { status: "active" as const }]),
    ),
  });
  const layer = document.createElement("div");
  document.body.append(layer);
  const screens = createScreens(layer);
  const talker = createTalker({
    dialogues: new Map(silent ? [] : [["mayor_owl", owlSaysThanks]]),
    state: session,
    timeOfDay: () => "day",
    onTalked: session.talkTo,
    t,
    screens,
    view: createDialogueView({
      url,
      t,
      onPress: () => talker.press(),
      onPick: (index) => talker.pick(index),
    }),
  });
  const celebrator = createCelebrator({
    session,
    items,
    lang: "en",
    t,
    url,
    rng: seededRng(1),
    screens,
  });

  /** Runs one tick in the order of the game loop in main.ts. */
  function tick(paw = false) {
    talker.update(TICK, { move: STILL, paw });
    celebrator.update(TICK, { paw });
  }

  return {
    session,
    screens,
    talker,
    celebrator,
    tick,
    /** Looks at the open screen for a second, and then presses paw. */
    lookAndPress() {
      for (let ticks = 0; ticks < 60; ticks++) {
        tick();
      }
      tick(true);
    },
    celebrated: () => layer.querySelector(".celebration-title")?.textContent,
  };
}

it("a quest finished in a conversation is celebrated once the conversation has closed", () => {
  const { session, talker, celebrator, tick, celebrated } = startGame([
    askTheMayor("say_hello"),
  ]);

  talker.talkTo("mayor_owl");
  expect(session.questStatus("say_hello")).toBe("done");
  tick();
  tick(true); // Shows the whole line.
  expect(talker.speaker()).toBe("mayor_owl");
  expect(celebrator.isOpen()).toBe(false);
  expect(celebrated()).toBeUndefined();

  tick(true); // Ends the conversation.
  expect(talker.speaker()).toBeUndefined();
  expect(celebrator.isOpen()).toBe(true);
  expect(celebrated()).toBe("Title of say_hello");
});

it("two quests finished together are celebrated one after the other, oldest first", () => {
  // Stands in for the browser's console: a silent villager gives a warning.
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const { talker, screens, celebrator, tick, lookAndPress, celebrated } =
    startGame([askTheMayor("first"), askTheMayor("second")], { silent: true });

  talker.talkTo("mayor_owl");
  tick();
  expect(celebrated()).toBe("Title of first");

  lookAndPress();
  expect(celebrated()).toBe("Title of second");

  lookAndPress();
  expect(screens.isOpen()).toBe(false);
  expect(celebrator.isOpen()).toBe(false);
});

it("a celebration that cannot be shown is logged, and the next one still opens", () => {
  // Stand in for the browser's console, and keep the test's output clean.
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const { talker, tick, celebrated } = startGame(
    [askTheMayor("broken", "nobody"), askTheMayor("whole")],
    { silent: true },
  );

  talker.talkTo("mayor_owl");
  tick();
  tick();

  expect(String(logged.mock.calls[0][0])).toContain("nobody");
  expect(celebrated()).toBe("Title of whole");
});
