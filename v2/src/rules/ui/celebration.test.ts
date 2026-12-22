import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { parseCatalog } from "../inventory/catalog";
import { parseQuest } from "../quest/definition";
import { Celebration, type CelebrationInput } from "./celebration";

/** Reads one of the game's own data files, such as "quests/berry_pie". */
function shipped(name: string): unknown {
  const file = new URL(`../../../../assets/data/${name}.json`, import.meta.url);
  return JSON.parse(readFileSync(file, "utf8"));
}

const items = parseCatalog(shipped("items"));
const berryPie = parseQuest(shipped("quests/berry_pie"));
const fixBridge = parseQuest(shipped("quests/fix_bridge"));

/** Every string-table key is shown as itself. */
const t = (key: string) => key;

const nothing: CelebrationInput = { paw: false, tap: false };
const paw: CelebrationInput = { ...nothing, paw: true };
const tap: CelebrationInput = { ...nothing, tap: true };

it.each([
  { name: "a tap right away is ignored", wait: 0, press: tap, closed: false },
  { name: "a tap at 0.3 s is ignored", wait: 18, press: tap, closed: false },
  { name: "paw at 0.3 s is ignored", wait: 18, press: paw, closed: false },
  { name: "a tap after 0.6 s closes it", wait: 39, press: tap, closed: true },
  { name: "paw after 0.6 s closes it", wait: 39, press: paw, closed: true },
  {
    name: "without a press it stays open",
    wait: 39,
    press: nothing,
    closed: false,
  },
])("$name", ({ wait, press, closed }) => {
  const celebration = new Celebration(berryPie, items, "en", t);
  for (let ticks = 0; ticks < wait; ticks++) {
    celebration.update(1 / 60, nothing);
  }

  celebration.update(1 / 60, press);

  expect(celebration.done()).toBe(closed);
});

it.each([
  {
    name: "an item and a sticker show the item's icon, then the sticker",
    quest: berryPie,
    icons: ["cookie", "sticker"],
  },
  {
    name: "the item shows its catalog icon, not its id",
    quest: {
      ...berryPie,
      reward: { item: "grandmas_hat", sticker: "hat_hero" },
    },
    icons: ["hat", "sticker"],
  },
  {
    name: "only a sticker shows only the sticker",
    quest: { ...berryPie, reward: { item: "", sticker: "pie_helper" } },
    icons: ["sticker"],
  },
  {
    name: "only an item shows only the item",
    quest: { ...berryPie, reward: { item: "cookie", sticker: "" } },
    icons: ["cookie"],
  },
  {
    name: "an item that the catalog does not know is left out",
    quest: { ...berryPie, reward: { item: "moon", sticker: "pie_helper" } },
    icons: ["sticker"],
  },
  {
    name: "a quest without a reward shows nothing",
    quest: fixBridge,
    icons: [],
  },
])("reward: $name", ({ quest, icons }) => {
  expect(new Celebration(quest, items, "en", t).rewardIcons).toEqual(icons);
});

it("shows the quest's title in the player's language, or its id without one", () => {
  const untranslated = {
    ...fixBridge,
    title: { en: "Fix the Bridge", sv: "" },
  };

  expect(new Celebration(fixBridge, items, "sv", t).title).toBe("Laga bron");
  expect(new Celebration(untranslated, items, "sv", t).title).toBe(
    "fix_bridge",
  );
});
