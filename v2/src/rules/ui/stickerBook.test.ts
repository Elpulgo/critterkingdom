import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseSpecies } from "../critter/species";
import type { Lang } from "../i18n/i18n";
import { parseCatalog } from "../inventory/catalog";
import { hint, stickerBook, type StickerEntry } from "./stickerBook";

/** Reads one of the game's own files, such as "critters.json". */
function shipped(file: string): unknown {
  const url = new URL(`../../../../assets/${file}`, import.meta.url);
  return JSON.parse(readFileSync(url, "utf8"));
}

const species = parseSpecies(shipped("critters.json"));
const items = parseCatalog(shipped("data/items.json"));

/** The book of a player with these stickers, over the shipped species. */
function bookWith(stickers: string[], companion?: string, lang: Lang = "en") {
  const has = (id: string) => stickers.includes(id);
  return stickerBook(species, has, companion, items, lang);
}

describe("the Sticker Book", () => {
  it.each([
    { name: "species stickers only", stickers: ["snail", "frog"] },
    {
      name: "quest and boss stickers too",
      stickers: ["snail", "frog", "hat_hero", "pie_helper", "grumbling_grub"],
    },
  ])(
    "shows every species in file order and counts the befriended ones, with $name",
    ({ stickers }) => {
      const { entries, progress } = bookWith(stickers);

      expect(progress).toBe("2/15");
      expect(entries.map(({ id }) => id)).toEqual([
        "firefly",
        "frog",
        "snail",
        "bird",
        "squirrel",
        "butterfly",
        "ladybug",
        "dragonfly",
        "caterpillar",
        "fawn",
        "raccoon",
        "turtle",
        "seal",
        "bat",
        "mole",
      ]);
      const unlocked = entries.filter((entry) => entry.unlocked);
      expect(unlocked.map(({ id }) => id)).toEqual(["frog", "snail"]);
    },
  );

  it("marks the companion and no other critter", () => {
    const { entries } = bookWith(["frog", "snail"], "snail");

    const companions = entries.filter((entry) => entry.companion);
    expect(companions.map(({ id }) => id)).toEqual(["snail"]);
  });

  it.each<{ lang: Lang; texts: Partial<StickerEntry> }>([
    {
      lang: "sv",
      texts: {
        name: "Groda",
        snackName: "Kaka",
        fact: "Grodor kan hoppa många gånger sin egen längd.",
      },
    },
    {
      lang: "en",
      texts: {
        name: "Frog",
        snackName: "Cookie",
        fact: "Frogs can jump many times their own length.",
      },
    },
  ])("tells about a critter in the player's language, $lang", (row) => {
    const { entries } = bookWith(["frog"], "frog", row.lang);

    expect(entries[1]).toEqual({
      id: "frog",
      habitat: "pond",
      snackIcon: "cookie",
      unlocked: true,
      companion: true,
      ...row.texts,
    });
  });

  it("shows ids for names that are missing, and no fact for a missing fact", () => {
    const owls = parseSpecies([
      {
        id: "owl",
        name: { en: "Owl" },
        fact: { en: "Owls fly silently." },
        habitat: "woods",
        likes: "moon_pie",
        rarity: "rare",
      },
    ]);

    const { entries } = stickerBook(owls, () => true, undefined, items, "sv");

    expect(entries).toEqual([
      {
        id: "owl",
        name: "owl",
        habitat: "woods",
        snackIcon: "",
        snackName: "moon_pie",
        fact: "",
        unlocked: true,
        companion: false,
      },
    ]);
  });

  it("hints where a silhouette lives and what it eats, but not what it is", () => {
    const { entries } = bookWith([]);

    expect(hint(entries[1], "?")).toEqual({
      id: "frog",
      name: "?",
      habitat: "pond",
      snackIcon: "cookie",
      snackName: "",
      fact: "",
      unlocked: false,
      companion: false,
    });
  });
});
