/** The flat colour that covers the picture while the critter changes maps. */
export interface FadeView {
  /** The element to put over the canvas and under the HUD, in the overlay. */
  readonly element: HTMLElement;
  /** Covers the picture this much, from 0 for not at all to 1 for fully. */
  show(opacity: number): void;
}

/** Makes the cover, which starts hidden. ui.css gives it its colour. */
export function createFadeView(): FadeView {
  const element = document.createElement("div");
  element.className = "fade";
  element.hidden = true;

  return {
    element,
    show(opacity) {
      // Not only see-through: the browser then has no extra layer to draw.
      element.hidden = opacity === 0;
      element.style.opacity = String(opacity);
    },
  };
}
