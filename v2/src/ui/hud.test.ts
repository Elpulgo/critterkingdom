// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { createInput } from "../app/input/input";
import { createHud, type HudOptions } from "./hud";

function createTestHud(options: Partial<HudOptions> = {}) {
  const hud = createHud({
    url: (path) => `/assets/${path}`,
    onPaw: () => {},
    onBackpack: () => {},
    ...options,
  });

  function find(selector: string): HTMLElement {
    const part = hud.element.querySelector<HTMLElement>(selector);
    if (!part) {
      throw new Error(`The HUD has no ${selector}`);
    }
    return part;
  }

  return { hud, find };
}

/** Where a part is, as its inline style says. */
function placeOf({ style }: HTMLElement) {
  const { left, top, width, height } = style;
  return { left, top, width, height };
}

it.each([
  ["Paw", { paw: true, backpack: false }],
  ["Backpack", { paw: false, backpack: true }],
])("a tap on the %s button is a press for exactly one tick", (name, seen) => {
  const input = createInput({
    canvas: document.createElement("canvas"),
    page: window,
    getGamepads: () => [],
    pick: () => undefined,
    touchPad: false,
  });
  const { find } = createTestHud({
    onPaw: () => input.press("paw"),
    onBackpack: () => input.press("backpack"),
  });

  find(`button[aria-label="${name}"]`).click();

  expect(input.read()).toMatchObject(seen);
  expect(input.read()).toMatchObject({ paw: false, backpack: false });
  input.dispose();
});

it("shows a full petal for each one left and an empty one for each lost", () => {
  const { hud, find } = createTestHud();
  hud.update({ petals: 3, maxPetals: 3 });

  hud.update({ petals: 2, maxPetals: 5 });

  const row = find('[role="img"]');
  const pictures = [...row.querySelectorAll("img")];
  expect(pictures.map((picture) => picture.getAttribute("src"))).toEqual([
    "/assets/sprites/ui/petal_full.png",
    "/assets/sprites/ui/petal_full.png",
    "/assets/sprites/ui/petal_empty.png",
    "/assets/sprites/ui/petal_empty.png",
    "/assets/sprites/ui/petal_empty.png",
  ]);
  expect(row.getAttribute("aria-label")).toBe("Petals: 2 of 5");
});

it("moves its parts to their places when the overlay is resized", () => {
  const { hud, find } = createTestHud();
  hud.update({ petals: 3, maxPetals: 3 });
  hud.resize({ width: 320, height: 568 });

  hud.resize({ width: 1024, height: 768 });

  expect(placeOf(find('[aria-label="Paw"]'))).toEqual({
    left: "900px",
    top: "644px",
    width: "96px",
    height: "96px",
  });
  expect(placeOf(find('[aria-label="Backpack"]'))).toEqual({
    left: "948px",
    top: "12px",
    width: "64px",
    height: "64px",
  });
  expect(placeOf(find('[role="img"]'))).toEqual({
    left: "12px",
    top: "12px",
    width: "104px",
    height: "32px",
  });
  expect(placeOf(find('[data-slot="quest-tracker"]'))).toEqual({
    left: "12px",
    top: "52px",
    width: "240px",
    height: "64px",
  });

  // More petals make the row wider without another resize.
  hud.update({ petals: 3, maxPetals: 5 });
  expect(find('[role="img"]').style.width).toBe("176px");
});
