// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { AssetError } from "../assets/assetError";
import type { BackpackTile } from "../rules/ui/backpack";
import { createBackpackView } from "./backpackView";

const berries: BackpackTile = {
  id: "berry",
  kind: "item",
  name: "Bär",
  icon: "berry",
  count: 3,
  active: false,
};
const cookie: BackpackTile = {
  id: "cookie",
  kind: "item",
  name: "Kaka",
  icon: "cookie",
  count: 1,
  active: false,
};
const wornHat: BackpackTile = {
  id: "grandmas_hat",
  kind: "hat",
  name: "Mormors hatt",
  icon: "hat",
  count: 1,
  active: true,
};
const stick: BackpackTile = {
  id: "stick",
  kind: "weapon",
  name: "Pinne",
  icon: "stick",
  count: 1,
  active: true,
};

const strings: Record<string, string> = {
  "ui.backpack.title": "Ryggsäck",
  "ui.backpack.close": "Stäng",
  "ui.backpack.empty": "Din ryggsäck är tom.",
  "ui.backpack.worn": "På dig",
  "ui.backpack.in_use": "Används",
};

/** Knows the picture of every icon here but the cookie's. */
function url(path: string): string {
  if (path.includes("cookie")) {
    throw new AssetError(path, undefined, "is not in the asset manifest");
  }
  return path;
}

/** The view on the page with these tiles, and what it has reported so far. */
function openBackpack(...tiles: BackpackTile[]) {
  const reported: string[] = [];
  const view = createBackpackView({
    url,
    t: (key) => strings[key],
    onTile: (id) => reported.push(id),
    onClose: () => reported.push("close"),
  });
  document.body.replaceChildren(view.element);
  view.show(tiles);

  function find(selector: string): HTMLElement {
    const found = view.element.querySelector<HTMLElement>(selector);
    if (!found) {
      throw new Error(`The backpack has no ${selector}`);
    }
    return found;
  }
  /** The hats and the weapons, which can be pressed. */
  const buttons = () => [
    ...view.element.querySelectorAll<HTMLElement>("[aria-pressed]"),
  ];
  return { view, reported, find, buttons };
}

/** What the browser sends for a tap of a finger. */
function tap(target: Element) {
  const init = { bubbles: true, pointerType: "touch" };
  target.dispatchEvent(new PointerEvent("pointerdown", init));
  target.dispatchEvent(new PointerEvent("click", { ...init, detail: 1 }));
}

it("reports a tapped hat or weapon, and nothing for a tapped snack", () => {
  const { reported, find, buttons } = openBackpack(berries, wornHat, stick);
  const [hatTile, stickTile] = buttons();

  tap(find(".backpack-item"));
  expect(reported).toEqual([]);

  tap(hatTile);
  tap(stickTile);
  expect(reported).toEqual(["grandmas_hat", "stick"]);
});

it("closes on the close button and outside the panel, but not beside a tile", () => {
  const { view, reported, find } = openBackpack(berries, stick);

  tap(find(".panel"));
  expect(reported).toEqual([]);

  tap(find('[aria-label="Stäng"]'));
  expect(reported).toEqual(["close"]);

  tap(view.element);
  expect(reported).toEqual(["close", "close"]);
});

it("closes on a press of Esc that the game does not see, but not on its repeats", () => {
  const { view, reported } = openBackpack(stick);
  const seenByGame: string[] = [];
  document.body.addEventListener("keydown", ({ code }) =>
    seenByGame.push(code),
  );
  const press = (code: string, repeat = false) =>
    view.element.dispatchEvent(
      new KeyboardEvent("keydown", { code, repeat, bubbles: true }),
    );

  // Still held from the press that opened the backpack.
  press("Escape", true);
  press("Space");
  expect(reported).toEqual([]);

  press("Escape");
  expect(reported).toEqual(["close"]);
  expect(seenByGame).toEqual(["Space"]);
});

it("shows a picture, the name and a count above 1, and marks what is worn or in use", () => {
  const { find } = openBackpack(berries, cookie, wornHat, stick);

  const tiles = [...find(".backpack-tiles").children].map((tile) => ({
    text: tile.textContent,
    picture: tile.querySelector("img")?.getAttribute("src"),
    pressed: tile.getAttribute("aria-pressed"),
  }));
  expect(tiles).toEqual([
    {
      text: "Bär×3",
      picture: "sprites/ui/icons/berry_64.png",
      pressed: null,
    },
    {
      text: "Kaka",
      picture: "sprites/ui/icons/star_64.png",
      pressed: null,
    },
    {
      text: "Mormors hattPå dig",
      picture: "sprites/ui/icons/hat_64.png",
      pressed: "true",
    },
    {
      text: "PinneAnvänds",
      picture: "sprites/ui/icons/stick_64.png",
      pressed: "true",
    },
  ]);
});

it("says that a backpack with only the Stick is empty, until something is in it", () => {
  const { view, find } = openBackpack(stick);
  const shown = () =>
    [...find(".backpack-tiles").children].map((part) => part.textContent);
  expect(shown()).toEqual(["Din ryggsäck är tom.", "PinneAnvänds"]);

  view.show([wornHat, stick]);
  expect(shown()).toEqual(["Mormors hattPå dig", "PinneAnvänds"]);
});

it("keeps the focus inside when the tiles change, so that Esc still closes it", () => {
  const { view, buttons } = openBackpack(wornHat, stick);
  view.element.tabIndex = -1;
  const [hatTile] = buttons();
  hatTile.focus();

  // The hat is taken off.
  view.show([{ ...wornHat, active: false }, stick]);
  expect(document.activeElement).toBe(hatTile);
  expect(hatTile.getAttribute("aria-pressed")).toBe("false");
  expect(hatTile.textContent).toBe("Mormors hatt");

  // The critter walked on and picked up a berry.
  view.show([berries, wornHat, stick]);
  expect(document.activeElement).toBe(view.element);
});
