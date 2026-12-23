// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { parseSpecies } from "../rules/critter/species";
import { Catalog, parseTable } from "../rules/i18n/i18n";
import { parseCatalog } from "../rules/inventory/catalog";
import { createSession } from "../rules/session/session";
import { createBackpackView } from "../ui/backpackView";
import { createScreens } from "../ui/screens";
import { createStickerBookView } from "../ui/stickerBookView";
import { createBackpack } from "./backpack";
import { createStickerBook } from "./stickerBook";

function shipped(file: string): unknown {
  return JSON.parse(
    readFileSync(`${import.meta.dirname}/../../../assets/${file}`, "utf8"),
  );
}

const species = parseSpecies(shipped("critters.json"));
const catalog = parseCatalog(shipped("data/items.json"));
const strings = new Catalog(
  new Map([["en", parseTable(shipped("data/strings/en.json"))]]),
  "en",
);

/** A game with a befriended snail and the two tabs, connected as in main.ts. */
function startGame() {
  const session = createSession([], catalog);
  session.setSpecies(species.map(({ id }) => id));
  session.befriend("snail", [], "");
  const layer = document.createElement("div");
  document.body.replaceChildren(layer);
  const t = (key: string) => strings.t(key);
  /** Every picture is there. */
  const url = (path: string) => path;
  const stickerBook = createStickerBook({
    session,
    species,
    items: catalog,
    lang: "en",
    view: createStickerBookView({
      url,
      t,
      onFollow: (id) => stickerBook.follow(id),
      onStay: () => stickerBook.stay(),
    }),
  });
  const backpack = createBackpack({
    session,
    catalog,
    lang: "en",
    t,
    screens: createScreens(layer),
    view: createBackpackView({
      url,
      t,
      onTile: (id) => backpack.tap(id),
      onClose: () => backpack.close(),
      stickers: stickerBook,
    }),
    onHat() {},
  });

  const button = (name: string) => {
    const found = [...layer.querySelectorAll("button")].find((each) =>
      [each.getAttribute("aria-label"), each.textContent].includes(name),
    );
    if (!found) {
      throw new Error(`There is no button called ${name}`);
    }
    return found;
  };
  return {
    session,
    backpack,
    button,
    /** Clicks as the keyboard and a screen reader do. */
    press: (name: string) => button(name).click(),
    grid: () => layer.querySelector(".stickers-grid")!,
    /** What the player sees: the title, and what is on the page under it. */
    seen: () => ({
      title: layer.querySelector(".backpack-title")?.textContent,
      items: layer.querySelectorAll(".backpack-tile").length,
      progress: layer.querySelector(".stickers-progress")?.textContent,
    }),
  };
}

const ITEMS_PAGE = { title: "Backpack", items: 1, progress: undefined };
const STICKERS_PAGE = { title: "Stickers", items: 0, progress: "1/15" };

it("the backpack opens on the items every time, and its Stickers tab shows the Sticker Book", () => {
  const { backpack, press, button, seen } = startGame();
  backpack.update(true);
  expect(seen()).toEqual(ITEMS_PAGE);
  expect(button("Backpack").classList.contains("button")).toBe(true);
  expect(button("Stickers").classList.contains("button")).toBe(true);

  press("Stickers");
  expect(seen()).toEqual(STICKERS_PAGE);
  press("Backpack");
  expect(seen()).toEqual(ITEMS_PAGE);

  press("Stickers");
  press("Close");
  expect(backpack.isOpen()).toBe(false);
  backpack.update(true);
  expect(seen()).toEqual(ITEMS_PAGE);
});

it("choosing the companion and sending it home shows in the open book, which starts at the top of its grid the next time", () => {
  const { session, backpack, press, button, seen, grid } = startGame();
  backpack.update(true);
  press("Stickers");
  grid().scrollTop = 120;
  press("Snail");

  press("Follow me");
  expect(session.companion()).toBe("snail");
  press("Stay home");
  expect(session.companion()).toBeUndefined();
  expect(button("Follow me")).toBeDefined();
  expect(backpack.isOpen()).toBe(true);

  press("Close");
  backpack.update(true);
  press("Stickers");
  expect(seen()).toEqual(STICKERS_PAGE);
  expect(grid().scrollTop).toBe(0);
});
