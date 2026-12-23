import type { StickerChoice } from "../rules/ui/stickerPicker";
import {
  closeOnEscape,
  createClickButton,
  createPart,
  createPicture,
  createSpan,
  iconUrl,
} from "./parts";
import type { GameScreen } from "./screens";
import type { AssetUrl } from "./theme";

export interface StickerPickerViewOptions {
  /** Tells where the browser can fetch the pictures. */
  url: AssetUrl;
  /** Looks up a text by its string-table key, in the player's language. */
  t: (key: string) => string;
  /**
   * Called with the id of the unlocked sticker that the player presses, or with ""
   * to take down the one that hangs there.
   */
  onPick: (id: string) => void;
  /**
   * Called when the player presses the close button, Esc or the screen outside
   * the panel. The view does not take itself off the screen.
   */
  onClose: () => void;
}

/** The screen where the player picks the sticker for a wall slot. */
export interface StickerPickerView extends GameScreen {
  /**
   * Offers these stickers for a slot that holds the current one, undefined for an
   * empty slot. Call it before opening.
   */
  show(choices: readonly StickerChoice[], current: string | undefined): void;
}

/**
 * Makes the sticker picker: a panel with a title, a close button and a button for
 * each sticker. A locked one is a dark shape that cannot be pressed. Its element
 * fills the screens layer, so that a tap outside the panel counts.
 */
export function createStickerPickerView({
  url,
  t,
  onPick,
  onClose,
}: StickerPickerViewOptions): StickerPickerView {
  const close = createClickButton(
    "stickers-close",
    onClose,
    createSpan("dialogue-icon dialogue-cross"),
  );
  close.setAttribute("aria-label", t("ui.wall.close"));

  const list = createPart("stickers-choices");
  const panel = createPart(
    "stickers-panel panel",
    createPart(
      "stickers-header",
      createSpan("stickers-title", t("ui.wall.title")),
      close,
    ),
    list,
  );
  const element = createPart("stickers", panel);

  // Not when the finger goes down: its click would press what is under the
  // screen, such as a button of the HUD.
  element.addEventListener("click", ({ target }) => {
    if (!panel.contains(target as Node)) {
      onClose();
    }
  });
  closeOnEscape(element, onClose);

  function createChoice(
    { id, name, unlocked }: StickerChoice,
    isCurrent: boolean,
  ): HTMLButtonElement {
    const picture = createPicture("stickers-picture");
    picture.src = url(`sprites/stickers/${id}.png`);
    const button = createClickButton(
      "stickers-choice",
      () => onPick(id),
      picture,
    );
    button.disabled = !unlocked;
    button.setAttribute("aria-label", name);
    button.setAttribute("aria-pressed", String(isCurrent));
    return button;
  }

  function createTakeDown(): HTMLButtonElement {
    const picture = createPicture("");
    picture.src = iconUrl(url, "sticker");
    return createClickButton(
      "stickers-take-down",
      () => onPick(""),
      picture,
      createSpan("dialogue-icon dialogue-cross"),
      createSpan("", t("ui.wall.takedown")),
    );
  }

  return {
    element,
    show(choices, current) {
      list.replaceChildren(
        ...(current === undefined ? [] : [createTakeDown()]),
        ...choices.map((choice) => createChoice(choice, choice.id === current)),
      );
    },
  };
}
