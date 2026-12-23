import type { AssetLoader } from "../assets/loader";
import { PALETTE } from "../render/palette";

/** Tells where the browser can fetch an asset. */
export type AssetUrl = AssetLoader<unknown, unknown>["url"];

/** The pictures ui.css draws with: sprites/ui/<name>.png as --img-<name>. */
const PICTURES = [
  "panel",
  "button",
  "button_pressed",
  "paw_button",
  "checkmark",
];

/** A colour of 0xrrggbb as CSS and SVG write it: pondBlue is #0099db. */
export function cssColor(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

/** The palette as CSS variables: pondBlue is --color-pond-blue. */
export function paletteCssVariables(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(PALETTE).map(([swatch, color]) => [
      `--color-${swatch.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`,
      cssColor(color),
    ]),
  );
}

/** Sets the variables that ui.css takes its colours and pictures from. */
export function applyTheme(root: HTMLElement, assetUrl: AssetUrl) {
  for (const [name, value] of Object.entries(paletteCssVariables())) {
    root.style.setProperty(name, value);
  }
  for (const picture of PICTURES) {
    root.style.setProperty(
      `--img-${picture.replaceAll("_", "-")}`,
      `url("${assetUrl(`sprites/ui/${picture}.png`)}")`,
    );
  }
}

/**
 * Loads the font of the UI. It never rejects: without Fredoka, the text stays
 * in the fallback font of ui.css.
 */
export async function loadUiFont(assetUrl: AssetUrl): Promise<void> {
  try {
    const source = `url("${assetUrl("fonts/Fredoka.ttf")}")`;
    // One file with every weight from light to bold.
    const font = new FontFace("Fredoka", source, { weight: "300 700" });
    document.fonts.add(await font.load());
  } catch (error) {
    console.warn("The UI is shown without its font:", error);
  }
}
