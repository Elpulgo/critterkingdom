// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createBounceView } from "./bounceView";
import { createScreens } from "./screens";

/** Opens Follow the Bounce with a frog, in a game in Swedish. */
function openWithFrog() {
  const layer = document.createElement("div");
  const view = createBounceView({
    url: (path) => path,
    lang: "sv",
    screens: createScreens(layer),
  });
  view.open({ species: { name: { sv: "Groda", en: "Frog" } } });
  return {
    view,
    find(selector: string): HTMLElement {
      const part = layer.querySelector<HTMLElement>(selector);
      if (!part) {
        throw new Error(`There is no ${selector}`);
      }
      return part;
    },
  };
}

/** What a browser sends for a tap. */
function tap(part: HTMLElement) {
  part.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  part.dispatchEvent(new PointerEvent("click", { bubbles: true, detail: 1 }));
}

it.each([
  { name: "Röd blomma", flower: 0 },
  { name: "Gul blomma", flower: 1 },
  { name: "Blå blomma", flower: 2 },
])("a tap on $name presses flower $flower once", ({ name, flower }) => {
  const { view, find } = openWithFrog();

  tap(find(`[aria-label="${name}"]`));

  expect(view.takePick()).toBe(flower);
  expect(view.takePick()).toBeUndefined();
});

it("a tap on the panel beside the flowers presses none", () => {
  const { view, find } = openWithFrog();

  tap(find(".bounce-panel"));

  expect(view.takePick()).toBeUndefined();
});

it.each(["min-width", "min-height"])(
  "the %s of a flower is at least 64 CSS pixels",
  (side) => {
    const css = readFileSync(`${import.meta.dirname}/ui.css`, "utf8");
    const styles = /^\.bounce-flower \{([^}]*)\}/m.exec(css)?.[1] ?? "";
    const size = new RegExp(`^ *${side}: (\\d+)px;$`, "m").exec(styles)?.[1];

    expect(Number(size)).toBeGreaterThanOrEqual(64);
  },
);
