// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { afterEach, expect, it } from "vitest";
import { AssetError } from "../assets/assetError";
import { parseSpecies } from "../rules/critter/species";
import { Catalog, parseTable } from "../rules/i18n/i18n";
import { parseCatalog } from "../rules/inventory/catalog";
import { stickerBook } from "../rules/ui/stickerBook";
import { createStickerBookView } from "./stickerBookView";

function shipped(file: string): unknown {
  return JSON.parse(
    readFileSync(`${import.meta.dirname}/../../../assets/${file}`, "utf8"),
  );
}

const species = parseSpecies(shipped("critters.json"));
const items = parseCatalog(shipped("data/items.json"));
const strings = new Catalog(
  new Map([["en", parseTable(shipped("data/strings/en.json"))]]),
  "en",
);

afterEach(() => document.body.replaceChildren());

/** Knows the picture of every icon here but the cookie's. */
function url(path: string): string {
  if (path.includes("cookie")) {
    throw new AssetError(path, undefined, "is not in the asset manifest");
  }
  return path;
}

/**
 * The book on the page, in a game where only the frog and the snail are
 * befriended. As the game does, it shows the book anew on every choice.
 */
function openBook(companion?: string) {
  const reported: string[] = [];
  const show = (id?: string) =>
    view.show(
      stickerBook(
        species,
        (sticker) => ["frog", "snail"].includes(sticker),
        id,
        items,
        "en",
      ),
    );
  const view = createStickerBookView({
    url,
    t: (key) => strings.t(key),
    onFollow(id) {
      reported.push(`follow ${id}`);
      show(id);
    },
    onStay() {
      reported.push("stay");
      show();
    },
  });
  document.body.append(view.element);
  show(companion);

  const buttons = () => [...view.element.querySelectorAll("button")];
  /** The pictures of the stickers whose button has such an element in it. */
  const stickersWith = (selector: string) =>
    buttons()
      .filter((button) => button.querySelector(selector))
      .map((button) => button.querySelector("img")?.getAttribute("src"));
  return {
    view,
    show,
    reported,
    stickersWith,
    /** The button with this text or, for one without any, this name. */
    button(name: string): HTMLButtonElement {
      const found = buttons().find(
        (button) =>
          (button.textContent || button.getAttribute("aria-label")) === name,
      );
      if (!found) {
        throw new Error(`The book has no button ${name}`);
      }
      return found;
    },
    buttonNames: () =>
      buttons().map(
        (button) => button.textContent || button.getAttribute("aria-label"),
      ),
  };
}

it("a befriended sticker opens all about its critter, and the back button leads to the grid again", () => {
  const { view, show, button, buttonNames, stickersWith } = openBook();
  expect(view.element.textContent).toBe("2/15");
  expect(buttonNames().slice(0, 4)).toEqual(["?", "Frog", "Snail", "?"]);
  expect(stickersWith(".stickers-silhouette")).toHaveLength(13);

  button("Frog").click();

  expect(view.element.textContent).toBe(
    "FrogPondCookieFrogs can jump many times their own length.Follow me",
  );
  expect(buttonNames()).toEqual(["Stickers", "Follow me"]);

  button("Stickers").click();

  expect(view.element.textContent).toBe("2/15");
  expect(buttonNames()).toHaveLength(15);

  show();
  expect(buttonNames()).toHaveLength(15);
});

it("a silhouette opens a hint of where it lives and what it likes, without name, fact or follow button", () => {
  const { view, button, buttonNames } = openBook();

  // The firefly's.
  button("?").click();

  expect(view.element.textContent).toBe("?Pond");
  expect(buttonNames()).toEqual(["Stickers"]);
  const pictures = [...view.element.querySelectorAll("img")].map((picture) =>
    picture.getAttribute("src"),
  );
  expect(pictures).toContain("sprites/ui/icons/berry_64.png");
});

it("the follow button makes the critter the companion, with a heart on its sticker, and then sends it home", () => {
  const { reported, button, buttonNames, stickersWith } = openBook("snail");
  expect(stickersWith('[src="sprites/ui/icons/heart_64.png"]')).toEqual([
    "sprites/stickers/snail.png",
  ]);

  button("Frog").click();
  button("Follow me").click();

  expect(reported).toEqual(["follow frog"]);
  expect(buttonNames()).toEqual(["Stickers", "Stay home"]);

  button("Stickers").click();
  expect(stickersWith('[src="sprites/ui/icons/heart_64.png"]')).toEqual([
    "sprites/stickers/frog.png",
  ]);

  button("Frog").click();
  button("Stay home").click();

  expect(reported).toEqual(["follow frog", "stay"]);
  expect(buttonNames()).toEqual(["Stickers", "Follow me"]);
});

it("keeps the keyboard's focus in the book when a page turns", () => {
  const { button } = openBook();

  button("Snail").focus();
  button("Snail").click();
  expect(document.activeElement).toBe(button("Stickers"));

  button("Follow me").focus();
  button("Follow me").click();
  expect(document.activeElement).toBe(button("Stay home"));

  button("Stickers").click();
  expect(document.activeElement).toBe(button("Snail"));
});
