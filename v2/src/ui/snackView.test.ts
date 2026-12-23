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
import { createBounceView } from "./bounceView";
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

/** At 60 ticks per second: 0.8 s of giggling, and 1.5 s until it closes. */
const GIGGLE_TICKS = 48;
const END_TICKS = 90;

/** Meets a frog, which likes cookies, in a game in Swedish. */
function meetFrog() {
  const session = createSession([], items);
  const wildlife = createWildlife(meadow, frogs, seededRng(1), {
    timeOfDay: () => "day",
  });
  wildlife.update(1 / 60, new Vec(-100, -100));
  const layer = document.createElement("div");
  const screens = createScreens(layer);
  const options = { url: (path: string) => path, lang: "sv", screens } as const;
  const befriender = createBefriender({
    session,
    wildlife,
    items,
    view: createSnackView(options),
    bounceView: createBounceView(options),
    rng: seededRng(1),
  });
  befriender.meet(wildlife.critters()[0].id);

  return {
    session,
    screens,
    layer,
    /** Runs this many ticks of the game, without a key pressed. */
    wait(ticks: number) {
      const nothing = { move: new Vec(0, 0), paw: false, backpack: false };
      for (let i = 0; i < ticks; i++) {
        befriender.update(1 / 60, nothing);
      }
    },
    snack(name: string): HTMLButtonElement {
      const button = [...layer.querySelectorAll("button")].find(
        ({ textContent }) => textContent === name,
      );
      if (!button) {
        throw new Error(`There is no snack called ${name}`);
      }
      return button;
    },
    highlighted: () =>
      [...layer.querySelectorAll(".snacks-choice-highlighted")].map(
        ({ textContent }) => textContent,
      ),
    triesLeft: () =>
      layer.querySelector("[role=img]")?.getAttribute("aria-label"),
  };
}

/** What a browser sends for the start or the end of a tap. */
function pointer(type: "pointerdown" | "click", part: HTMLElement) {
  const detail = type === "click" ? 1 : 0;
  part.dispatchEvent(new PointerEvent(type, { bubbles: true, detail }));
}

function tap(part: HTMLElement) {
  pointer("pointerdown", part);
  pointer("click", part);
}

it("a wrong snack costs one of the three tries, and the liked one befriends the critter and closes the choice", () => {
  const { session, screens, layer, snack, triesLeft, wait } = meetFrog();
  expect(layer.textContent).toBe("GrodaBärKakaNöt");
  expect(triesLeft()).toBe("3/3");

  tap(snack("Nöt"));
  wait(1);

  expect(screens.isOpen()).toBe(true);
  expect(triesLeft()).toBe("2/3");
  expect(session.stickers()).toEqual([]);

  wait(GIGGLE_TICKS);
  // As a keyboard or a screen reader presses it.
  snack("Kaka").click();
  wait(1 + END_TICKS);

  expect(screens.isOpen()).toBe(false);
  expect(session.stickers()).toEqual(["frog"]);
});

it("a tap on a snack while the critter giggles costs no try, not even once it has stopped", () => {
  const { session, snack, triesLeft, wait } = meetFrog();
  tap(snack("Nöt"));
  wait(1);

  tap(snack("Bär"));
  wait(GIGGLE_TICKS + 1);

  expect(triesLeft()).toBe("2/3");
  tap(snack("Kaka"));
  wait(1);
  expect(session.stickers()).toEqual(["frog"]);
});

it("the tap that met the critter gives it no snack when it ends on one", () => {
  const { screens, snack, triesLeft, wait } = meetFrog();

  pointer("click", snack("Nöt"));
  wait(1);

  expect(screens.isOpen()).toBe(true);
  expect(triesLeft()).toBe("3/3");
});

it("the highlight starts on the middle snack and moves to the one that was tapped", () => {
  const { snack, highlighted, wait } = meetFrog();
  expect(highlighted()).toEqual(["Kaka"]);

  tap(snack("Nöt"));
  wait(1);

  expect(highlighted()).toEqual(["Nöt"]);
});

it.each(["min-width", "min-height"])(
  "the %s of a snack button is at least 64 CSS pixels",
  (side) => {
    const css = readFileSync(`${import.meta.dirname}/ui.css`, "utf8");
    const styles = /^\.snacks-choice \{([^}]*)\}/m.exec(css)?.[1] ?? "";
    const size = new RegExp(`^ *${side}: (\\d+)px;$`, "m").exec(styles)?.[1];

    expect(Number(size)).toBeGreaterThanOrEqual(64);
  },
);
