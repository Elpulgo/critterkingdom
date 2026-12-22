// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import { createScreens } from "./screens";

afterEach(() => document.body.replaceChildren());

/** A page with a button that has the focus, below the layer for the screens. */
function createTestPage() {
  const button = document.createElement("button");
  const layer = document.createElement("div");
  document.body.append(button, layer);
  button.focus();
  return { button, layer, screens: createScreens(layer) };
}

function createScreen() {
  return { element: document.createElement("section") };
}

it("opens a screen with the focus on it, and gives the focus back when it closes", () => {
  const { button, layer, screens } = createTestPage();
  const backpack = createScreen();
  expect(screens.isOpen()).toBe(false);
  expect(layer.hidden).toBe(true);

  screens.show(backpack);

  expect(screens.isOpen()).toBe(true);
  expect(layer.hidden).toBe(false);
  expect([...layer.children]).toEqual([backpack.element]);
  expect(document.activeElement).toBe(backpack.element);

  screens.hide();

  expect(screens.isOpen()).toBe(false);
  expect(layer.hidden).toBe(true);
  expect([...layer.children]).toEqual([]);
  expect(document.activeElement).toBe(button);
});

it("replaces the open screen by a second one, and still gives the focus back", () => {
  const { button, layer, screens } = createTestPage();
  const settings = createScreen();
  screens.show(createScreen());

  screens.show(settings);

  expect(layer.children).toHaveLength(1);
  expect(layer.firstElementChild).toBe(settings.element);
  expect(document.activeElement).toBe(settings.element);

  screens.hide();

  expect(screens.isOpen()).toBe(false);
  expect(document.activeElement).toBe(button);
});
