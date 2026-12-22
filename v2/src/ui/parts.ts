import { AssetError } from "../assets/assetError";
import type { AssetUrl } from "./theme";

/** MouseEvent.button for the left button, a finger and the tip of a pen. */
export const MAIN_BUTTON = 0;

/** The icon that stands in for one without a picture. */
const UNKNOWN_ICON = "star";

/** The portrait that every villager has. */
export const NEUTRAL_FACE = "neutral";

export function createPart(
  className: string,
  ...children: Node[]
): HTMLElement {
  const part = document.createElement("div");
  part.className = className;
  part.append(...children);
  return part;
}

/** Makes a picture without a name: the text beside it says what it shows. */
export function createPicture(className: string): HTMLImageElement {
  const picture = document.createElement("img");
  picture.className = className;
  picture.alt = "";
  return picture;
}

/** Where the picture of an icon is: a star for an icon without any. */
export function iconUrl(url: AssetUrl, icon: string): string {
  try {
    return url(`sprites/ui/icons/${icon}_64.png`);
  } catch (error) {
    if (!(error instanceof AssetError) || icon === UNKNOWN_ICON) {
      throw error;
    }
    return iconUrl(url, UNKNOWN_ICON);
  }
}

/** Where the villager's portrait is: the neutral one for a face without any. */
export function portraitUrl(url: AssetUrl, npc: string, face: string): string {
  try {
    return url(`sprites/portraits/${npc}_${face}.png`);
  } catch (error) {
    if (!(error instanceof AssetError) || face === NEUTRAL_FACE) {
      throw error;
    }
    return portraitUrl(url, npc, NEUTRAL_FACE);
  }
}
