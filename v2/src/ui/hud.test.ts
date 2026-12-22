// @vitest-environment happy-dom
import { describe, expect, it, onTestFinished } from "vitest";
import { createInput } from "../app/input/input";
import { createAssetLoader } from "../assets/loader";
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

/** The HUD's buttons with the real input, and one of them to press. */
function createButtonTest(name: string) {
  const input = createInput({
    canvas: document.createElement("canvas"),
    page: window,
    getGamepads: () => [],
    pick: () => undefined,
    touchPad: false,
  });
  onTestFinished(() => input.dispose());
  const { find } = createTestHud({
    onPaw: () => input.press("paw"),
    onBackpack: () => input.press("backpack"),
  });
  return { input, button: find(`button[aria-label="${name}"]`) };
}

const NO_PRESS = { paw: false, backpack: false };

describe.each([
  ["Paw", { paw: true, backpack: false }],
  ["Backpack", { paw: false, backpack: true }],
])("the %s button", (name, pressed) => {
  it.each([
    ["finger", { pointerType: "touch" }],
    ["left mouse button", { pointerType: "mouse", button: 0 }],
  ])(
    "presses once when a %s goes down, and not again for its click",
    (_pointer, init) => {
      const { input, button } = createButtonTest(name);

      button.dispatchEvent(new PointerEvent("pointerdown", init));
      expect(input.read()).toMatchObject(pressed);
      expect(input.read()).toMatchObject(NO_PRESS);

      button.dispatchEvent(new PointerEvent("click", { ...init, detail: 1 }));
      expect(input.read()).toMatchObject(NO_PRESS);
    },
  );

  it("presses once for a click without a pointer, as a screen reader sends", () => {
    const { input, button } = createButtonTest(name);

    button.click();

    expect(input.read()).toMatchObject(pressed);
    expect(input.read()).toMatchObject(NO_PRESS);
  });
});

it("a right mouse button on the paw button presses nothing", () => {
  const { input, button } = createButtonTest("Paw");

  button.dispatchEvent(
    new PointerEvent("pointerdown", { pointerType: "mouse", button: 2 }),
  );

  expect(input.read()).toMatchObject(NO_PRESS);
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

describe("the quest tracker", () => {
  const { url } = createAssetLoader({
    manifest: Object.fromEntries(
      ["backpack", "speech", "berry", "star"]
        .map((icon) => `sprites/ui/icons/${icon}_64.png`)
        .map((path) => [path, { url: path, bytes: 1 }]),
    ),
    baseUrl: "/assets/",
    // Stand in for the network and the browser's decoding: only url is used.
    fetch: () => Promise.reject(new Error("nothing is loaded here")),
    decodeImage: () => Promise.resolve(undefined),
    decodeAudio: () => Promise.resolve(undefined),
    strict: true,
    fallbacks: { image: undefined, audio: undefined },
  });

  it("shows each quest's counter and icon, and a star for an icon without a picture", () => {
    const { hud, find } = createTestHud({ url });

    hud.showQuests([
      { quest: "fix_bridge", icon: "plank", counter: "0/3" },
      { quest: "berry_pie", icon: "berry", counter: "2/5" },
    ]);

    const tracker = find('[data-slot="quest-tracker"]');
    expect(tracker.hidden).toBe(false);
    const rows = [...tracker.children].map((row) => ({
      icon: row.querySelector("img")?.getAttribute("src"),
      text: row.textContent,
    }));
    expect(rows).toEqual([
      { icon: "/assets/sprites/ui/icons/star_64.png", text: "0/3" },
      { icon: "/assets/sprites/ui/icons/berry_64.png", text: "2/5" },
    ]);
  });

  it("is hidden again when no quest is active any more", () => {
    const { hud, find } = createTestHud({ url });
    hud.showQuests([{ quest: "berry_pie", icon: "berry", counter: "2/5" }]);

    hud.showQuests([]);

    expect(find('[data-slot="quest-tracker"]').hidden).toBe(true);
  });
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
