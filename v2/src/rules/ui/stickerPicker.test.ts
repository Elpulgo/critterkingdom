import { expect, it } from "vitest";
import { parseSpecies } from "../critter/species";
import { parseCatalog } from "../inventory/catalog";
import { Inventory } from "../inventory/inventory";
import { stickerChoices } from "./stickerPicker";

function species(id: string, en: string, sv: string) {
  const name = { en, sv };
  return { id, name, habitat: "pond", likes: "berry", rarity: "common" };
}

it("offers the species' stickers first, in their order, then the others by id, and names only the unlocked ones", () => {
  const critters = parseSpecies([
    species("snail", "Snail", "Snigel"),
    species("frog", "Frog", "Groda"),
    species("undrawn", "Undrawn", "Oritad"),
    species("bird", "Bird", "Fågel"),
  ]);
  const drawn = ["tree_waker", "bird", "acorn", "frog", "snail"];
  const inventory = new Inventory(parseCatalog([]));
  inventory.unlockSticker("tree_waker");
  inventory.unlockSticker("frog");

  expect(
    stickerChoices(critters, drawn, inventory, "sv", (key) => key),
  ).toEqual([
    { id: "snail", name: "ui.sticker.unknown", unlocked: false },
    { id: "frog", name: "Groda", unlocked: true },
    { id: "bird", name: "ui.sticker.unknown", unlocked: false },
    { id: "acorn", name: "ui.sticker.unknown", unlocked: false },
    { id: "tree_waker", name: "sticker.tree_waker", unlocked: true },
  ]);
});
