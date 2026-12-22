export interface Overlay {
  /** The element to put on the page, after the canvas so that it is on top. */
  readonly root: HTMLElement;
  /** Holds what is always on the screen while the player walks around. */
  readonly hud: HTMLElement;
  /** Holds the screens that open over the HUD, such as the backpack. */
  readonly screens: HTMLElement;
}

/**
 * Makes the root of the UI: a layer for the HUD with a layer for screens on top
 * of it. ui.css places them, and lets every touch beside a part of the HUD
 * through to the canvas below. createScreens shows and hides the screens layer.
 */
export function createOverlay(): Overlay {
  const root = createLayer("overlay");
  const hud = createLayer("overlay-hud");
  const screens = createLayer("overlay-screens");
  root.append(hud, screens);
  return { root, hud, screens };
}

function createLayer(className: string): HTMLElement {
  const layer = document.createElement("div");
  layer.className = className;
  return layer;
}
