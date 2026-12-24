// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, it } from "vitest";
import { parseDialogue } from "../rules/dialogue/dialogue";
import { Vec } from "../rules/geom/geom";
import type { Lang } from "../rules/i18n/i18n";
import { parseCatalog } from "../rules/inventory/catalog";
import { parseQuest } from "../rules/quest/definition";
import { seededRng } from "../rules/random";
import { MemoryStore } from "../rules/save/store";
import { createSession, restoreSession } from "../rules/session/session";
import { createBackpackView } from "../ui/backpackView";
import { createDialogueView } from "../ui/dialogueView";
import { createScreens } from "../ui/screens";
import { createBackpack } from "./backpack";
import { createCelebrator } from "./celebrate";
import { openSaving } from "./save/saving";
import { sessionItems } from "./sessionItems";
import { createTalker } from "./talk";

const TICK = 1 / 60;
const here = { map: "meadow", position: new Vec(3, 4) };

const catalog = parseCatalog(
  JSON.parse(
    // Not new URL: happy-dom's URL is no file URL to node:fs.
    readFileSync(
      join(
        fileURLToPath(import.meta.url),
        "../../../../assets/data/items.json",
      ),
      "utf8",
    ),
  ),
);

/** The next talk with the mayor finishes it. */
const sayHello = parseQuest({
  id: "say_hello",
  giver: "mayor_owl",
  title: { en: "Say Hello", sv: "" },
  steps: [{ type: "talk", npc: "mayor_owl" }],
});

const owlSaysHello = parseDialogue({
  npc: "mayor_owl",
  nodes: {
    start: { if: [], lines: [{ text: "owl.hello", face: "happy" }] },
  },
});

/** Every string-table key is shown as itself. */
const t = (key: string) => key;
/** Every picture is there. */
const url = (path: string) => path;

afterEach(() => document.body.replaceChildren());

/**
 * Opens the game on what the store holds, connected as in main.ts, and says what
 * the player does and sees in it.
 */
function openGame(store = new MemoryStore(), lang: Lang = "en") {
  const restore = (state: unknown) =>
    restoreSession([sayHello], catalog, state);
  const saving = openSaving({ store, checkSession: restore });
  const session = saving.start.session
    ? restore(saving.start.session)
    : createSession([sayHello], catalog);
  saving.useSession(() => session.snapshot());
  session.onSavePoint(() => saving.markDirty());
  const items = sessionItems(session, "meadow");
  const layer = document.createElement("div");
  document.body.replaceChildren(layer);
  const screens = createScreens(layer);
  const talker = createTalker({
    dialogues: new Map([["mayor_owl", owlSaysHello]]),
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
    items: catalog,
    lang,
    t,
    url,
    rng: seededRng(1),
    screens,
  });
  /** What the fox was told to wear, after each tap on a hat. */
  const foxHats: (string | undefined)[] = [];
  const backpack = createBackpack({
    session,
    catalog,
    lang,
    t,
    screens,
    view: createBackpackView({
      url,
      t,
      onTile: (id) => backpack.tap(id),
      onClose: () => backpack.close(),
    }),
    onHat: (id) => foxHats.push(id),
  });

  /** Runs one tick in the order of the game loop in main.ts. */
  function tick({ paw = false, askBackpack = false } = {}) {
    const move = new Vec(0, 0);
    talker.update(TICK, { move, paw });
    celebrator.update(TICK, { paw });
    backpack.update(askBackpack);
    saving.flush(here);
  }

  const tiles = () => [
    ...layer.querySelectorAll<HTMLElement>(".backpack-item, .backpack-tile"),
  ];
  const nameOf = (tile: HTMLElement) =>
    tile.querySelector(".backpack-name")?.textContent;

  return {
    session,
    screens,
    talker,
    celebrator,
    backpack,
    foxHats,
    tick,
    pickUp: (objectId: number, itemId: string) =>
      items.pick({ objectId, itemId, quest: "", pos: new Vec(1, 1) }),
    names: () => tiles().map(nameOf),
    /** The names of the worn hat and the weapon in use. */
    marked: () =>
      tiles()
        .filter((tile) => tile.getAttribute("aria-pressed") === "true")
        .map(nameOf),
    tapTile(name: string) {
      const tile = tiles().find((each) => nameOf(each) === name);
      if (!tile) {
        throw new Error(`The backpack has no tile called ${name}`);
      }
      tile.click();
    },
    pressClose: () =>
      layer.querySelector<HTMLElement>(".backpack-close")?.click(),
  };
}

it("shows what was picked up from the map, named in the player's language", () => {
  const game = openGame(new MemoryStore(), "sv");
  game.pickUp(7, "berry");
  game.tick();
  expect(game.screens.isOpen()).toBe(false);

  game.tick({ askBackpack: true });
  expect(game.names()).toEqual(["Bär", "weapon.stick"]);

  // A walk that began before the backpack opened ends at a hat.
  game.pickUp(8, "grandmas_hat");
  game.tick();
  expect(game.names()).toEqual(["Bär", "Mormors hatt", "weapon.stick"]);
});

it("closes on its close button and opens again when asked", () => {
  const game = openGame();
  game.tick({ askBackpack: true });

  game.pressClose();
  expect(game.screens.isOpen()).toBe(false);
  game.tick();
  expect(game.screens.isOpen()).toBe(false);

  game.tick({ askBackpack: true });
  expect(game.names()).toEqual(["weapon.stick"]);
});

it("a tap on a held hat puts it on, and it is still worn after a save and load", () => {
  const store = new MemoryStore();
  const game = openGame(store);
  game.pickUp(7, "grandmas_hat");
  game.tick({ askBackpack: true });
  expect(game.marked()).toEqual(["weapon.stick"]);

  game.tapTile("Grandma's Hat");
  expect(game.marked()).toEqual(["Grandma's Hat", "weapon.stick"]);
  expect(game.foxHats).toEqual(["grandmas_hat"]);
  expect(game.backpack.isOpen()).toBe(true);
  game.tick();

  expect(openGame(store).session.inventory().hat()).toBe("grandmas_hat");
});

it("a tap on the worn hat takes it off, and it stays off after a save and load", () => {
  const store = new MemoryStore();
  const game = openGame(store);
  game.pickUp(7, "grandmas_hat");
  game.tick({ askBackpack: true });
  game.tapTile("Grandma's Hat");
  game.tick();

  game.tapTile("Grandma's Hat");
  expect(game.marked()).toEqual(["weapon.stick"]);
  expect(game.foxHats).toEqual(["grandmas_hat", undefined]);
  game.tick();

  const inventory = openGame(store).session.inventory();
  expect(inventory.hat()).toBeUndefined();
  expect(inventory.count("grandmas_hat")).toBe(1);
});

it("a tap on the Stick puts it in use instead of the Sturdy Stick, also after a save and load", () => {
  const store = new MemoryStore();
  const game = openGame(store);
  // As the Grumbling Grub does when it is befriended.
  game.session.inventory().grantWeapon("sturdy_stick");
  game.tick({ askBackpack: true });
  expect(game.marked()).toEqual(["weapon.sturdy_stick"]);

  game.tapTile("weapon.stick");
  expect(game.marked()).toEqual(["weapon.stick"]);
  game.tick();

  const reloaded = openGame(store);
  reloaded.tick({ askBackpack: true });
  expect(reloaded.names()).toEqual(["weapon.stick", "weapon.sturdy_stick"]);
  expect(reloaded.marked()).toEqual(["weapon.stick"]);
});

it("does not open over a conversation or a celebration", () => {
  const game = openGame();
  game.session.startQuest("say_hello");
  game.talker.talkTo("mayor_owl");

  game.tick({ askBackpack: true });
  expect(game.talker.speaker()).toBe("mayor_owl");
  expect(game.backpack.isOpen()).toBe(false);

  game.tick({ paw: true }); // Shows the whole line.
  // Ends the conversation, and the celebration opens in the same tick.
  game.tick({ paw: true, askBackpack: true });
  expect(game.talker.speaker()).toBeUndefined();
  expect(game.celebrator.isOpen()).toBe(true);
  expect(game.backpack.isOpen()).toBe(false);
  expect(game.names()).toEqual([]);
});
