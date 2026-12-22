// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { AssetError } from "../assets/assetError";
import { parseCatalog } from "../rules/inventory/catalog";
import { parseQuest } from "../rules/quest/definition";
import { seededRng } from "../rules/random";
import { Celebration } from "../rules/ui/celebration";
import { createCelebrationView } from "./celebrationView";

const items = parseCatalog([
  {
    id: "grandmas_hat",
    name: { en: "Grandma's Hat", sv: "Mormors hatt" },
    icon: "hat",
  },
  { id: "cookie", name: { en: "Cookie", sv: "Kaka" }, icon: "cookie" },
]);

/** Every picture that the quests here need, but none of a cookie. */
const pictures = [
  "sprites/portraits/baker_badger_happy.png",
  "sprites/ui/icons/hat_64.png",
  "sprites/ui/icons/star_64.png",
  "sprites/ui/icons/sticker_64.png",
];

function url(path: string): string {
  if (!pictures.includes(path)) {
    throw new AssetError(path, undefined, "is not in the asset manifest");
  }
  return path;
}

const strings: Record<string, string> = {
  "ui.quest.done": "Bra jobbat!",
  "npc.baker_badger.name": "Bagare Grävling",
};

it.each([
  {
    name: "a hat and a sticker",
    reward: { item: "grandmas_hat", sticker: "pie_helper" },
    want: ["sprites/ui/icons/hat_64.png", "sprites/ui/icons/sticker_64.png"],
  },
  {
    name: "a star for a cookie, which has no picture",
    reward: { item: "cookie" },
    want: ["sprites/ui/icons/star_64.png"],
  },
  { name: "nothing for a quest without a reward", reward: {}, want: [] },
])(
  "shows the finished quest, its happy giver and a picture per reward: $name",
  ({ reward, want }) => {
    const quest = parseQuest({
      id: "berry_pie",
      giver: "baker_badger",
      title: { en: "Berry Pie", sv: "Bärpaj" },
      steps: [{ type: "talk", npc: "baker_badger" }],
      reward,
    });
    const { element } = createCelebrationView(
      new Celebration(quest, items, "sv", (key) => strings[key]),
      { url, rng: seededRng(1), onPress: () => {} },
    );

    expect(element.textContent).toBe("Bra jobbat!BärpajBagare Grävling");
    const shown = [...element.querySelectorAll("img")].map((picture) =>
      picture.getAttribute("src"),
    );
    expect(shown).toEqual([
      "sprites/portraits/baker_badger_happy.png",
      ...want,
    ]);
  },
);
