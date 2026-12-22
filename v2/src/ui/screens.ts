/** Something that opens over the HUD, such as the backpack. */
export interface GameScreen {
  /** The element to show, which gets the focus. */
  readonly element: HTMLElement;
}

export interface Screens {
  /** Opens a screen, in place of the one that is open, if any. */
  show(screen: GameScreen): void;
  /** Closes the open screen, if any. */
  hide(): void;
  isOpen(): boolean;
}

/**
 * Shows one screen at a time in the screens layer of the overlay. The layer is
 * hidden while no screen is open, because it keeps every touch from the canvas.
 */
export function createScreens(layer: HTMLElement): Screens {
  let open = false;
  /** What had the focus before the first screen opened. */
  let focusedBefore: Element | null = null;
  layer.hidden = true;

  return {
    show({ element }) {
      if (!open) {
        focusedBefore = document.activeElement;
      }
      open = true;
      layer.replaceChildren(element);
      layer.hidden = false;
      // Lets code focus it, without a stop for the Tab key.
      element.tabIndex = -1;
      element.focus();
    },
    hide() {
      if (!open) {
        return;
      }
      open = false;
      layer.replaceChildren();
      layer.hidden = true;
      if (focusedBefore instanceof HTMLElement) {
        focusedBefore.focus();
      }
      focusedBefore = null;
    },
    isOpen: () => open,
  };
}
