// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createBefriender } from "../app/befriend";
import { createWildlife } from "../app/wildlife";
import { parseSpecies } from "../rules/critter/species";
import { Vec } from "../rules/geom/geom";
import { parseCatalog } from "../rules/inventory/catalog";
import { seededRng } from "../rules/random";
import { createSession } from "../rules/session/session";
import { parseMap } from "../rules/world/tilemap";
import { createScreens } from "./screens";
import { createSnackView } from "./snackView";

function shipped(file: string): unknown {
  return JSON.parse(
    readFileSync(`${import.meta.dirname}/../../../assets/${file}`, "utf8"),
  );
}

const items = parseCatalog(shipped("data/items.json"));
const meadow = parseMap(shipped("maps/meadow.tmj"));
const frogs = parseSpecies(shipped("critters.json")).filter(
  ({ id }) => id === "frog",
);

/** Meets a frog, which likes cookies, in a game in Swedish. */
function meetFrog() {
  const session = createSession([], items);
  const wildlife = createWildlife(meadow, frogs, seededRng(1), {
    timeOfDay: () => "day",
  });
  wildlife.update(1 / 60, new Vec(-100, -100));
  const layer = document.createElement("div");
  const screens = createScreens(layer);
  const view = createSnackView({ url: (path) => path, lang: "sv", screens });
  createBefriender({ session, wildlife, items, view }).meet(
    wildlife.critters()[0].id,
  );

  return {
    session,
    screens,
    layer,
    snack(name: string): HTMLButtonElement {
      const button = [...layer.querySelectorAll("button")].find(
        ({ textContent }) => textContent === name,
      );
      if (!button) {
        throw new Error(`There is no snack called ${name}`);
      }
      return button;
    },
    triesLeft: () =>
      layer.querySelector("[role=img]")?.getAttribute("aria-label"),
  };
}

/** What a browser sends for a tap, or only for its end. */
function pointer(type: "pointerdown" | "click", part: HTMLElement) {
  const detail = type === "click" ? 1 : 0;
  part.dispatchEvent(new PointerEvent(type, { bubbles: true, detail }));
}

it("a wrong snack costs one of the three tries, and the liked one befriends the critter and closes the choice", () => {
  const { session, screens, layer, snack, triesLeft } = meetFrog();
  expect(layer.textContent).toBe("GrodaBärKakaNöt");
  expect(triesLeft()).toBe("3/3");

  const nut = snack("Nöt");
  pointer("pointerdown", nut);
  pointer("click", nut);

  expect(screens.isOpen()).toBe(true);
  expect(triesLeft()).toBe("2/3");
  expect(session.stickers()).toEqual([]);

  // As a keyboard or a screen reader presses it.
  snack("Kaka").click();

  expect(screens.isOpen()).toBe(false);
  expect(session.stickers()).toEqual(["frog"]);
});

it("the tap that met the critter gives it no snack when it ends on one", () => {
  const { screens, snack, triesLeft } = meetFrog();

  pointer("click", snack("Nöt"));

  expect(screens.isOpen()).toBe(true);
  expect(triesLeft()).toBe("3/3");
});
