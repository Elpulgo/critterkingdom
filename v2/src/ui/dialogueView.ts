import { AssetError } from "../assets/assetError";
import type { Choice } from "../rules/dialogue/dialogue";
import type { DialogueBox } from "../rules/ui/dialogueBox";
import type { GameScreen } from "./screens";
import type { AssetUrl } from "./theme";

/** MouseEvent.button for the left button, a finger and the tip of a pen. */
const MAIN_BUTTON = 0;

/** The portrait that every villager has. */
const NEUTRAL_FACE = "neutral";

export interface DialogueViewOptions {
  /** Tells where the browser can fetch the pictures. */
  url: AssetUrl;
  /** Looks up a text by its string-table key, in the player's language. */
  t: (key: string) => string;
  /** Called when the player taps anywhere but on a choice button. */
  onPress: () => void;
  /** Called with the index of the choice button that the player picks. */
  onPick: (index: number) => void;
}

/** What the view shows of a DialogueBox. */
export type DialogueState = Pick<
  DialogueBox,
  "npc" | "nameKey" | "face" | "text" | "choices" | "highlighted"
>;

/** The box at the bottom of the screen in which a villager talks. */
export interface DialogueView extends GameScreen {
  /** Shows the state of the conversation; made to be called on every tick. */
  show(state: DialogueState): void;
}

/**
 * Makes the dialogue box: the villager's portrait, name and typed text, with the
 * choice buttons above it. Its element fills the screens layer, so that a tap
 * anywhere on the screen is a press. It is empty before the first show.
 */
export function createDialogueView({
  url,
  t,
  onPress,
  onPick,
}: DialogueViewOptions): DialogueView {
  let portrait = createPicture("dialogue-portrait");
  const name = createPart("dialogue-name");
  const text = createPart("dialogue-text");
  const words = createPart("dialogue-words", name, text);
  const box = createPart("dialogue-box panel", portrait, words);
  const choiceRow = createPart("dialogue-choices");
  const element = createPart("dialogue", choiceRow, box);

  let shownNpc: string | undefined;
  let shownFace: string | undefined;
  let shownChoices: readonly Choice[] = [];
  let buttons: HTMLButtonElement[] = [];
  /** Whether the last pointer to go down did so beside the choice buttons. */
  let pressedBeside = false;

  element.addEventListener("pointerdown", ({ target, button }) => {
    pressedBeside = !buttons.some((choice) => choice.contains(target as Node));
    if (pressedBeside && button === MAIN_BUTTON) {
      onPress();
    }
  });

  function showPortrait(npc: string, face: string) {
    if (npc === shownNpc && face === shownFace) {
      return;
    }
    const src = portraitUrl(url, npc, face);
    if (npc !== shownNpc) {
      // An image shows its old picture until the new one has loaded, which would
      // put the villager before this one next to the new name.
      const previous = portrait;
      portrait = createPicture("dialogue-portrait");
      previous.replaceWith(portrait);
    }
    portrait.src = src;
    shownNpc = npc;
    shownFace = face;
  }

  function showChoices(choices: readonly Choice[]) {
    // A button that was made again while a finger is on it would get no click.
    if (
      choices.length === shownChoices.length &&
      choices.every((choice, i) => choice === shownChoices[i])
    ) {
      return;
    }
    buttons = choices.map(createChoiceButton);
    choiceRow.replaceChildren(...buttons);
    shownChoices = choices;
  }

  function createChoiceButton(choice: Choice, index: number) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "dialogue-choice button";
    const icon = createIcon(choice.icon);
    if (icon) {
      button.append(icon);
    }
    const label = document.createElement("span");
    label.textContent = t(choice.text);
    button.append(label);
    button.addEventListener("click", ({ detail }) => {
      // The tap that shows the buttons can end on one that came up under the
      // finger. A click without a pointer has a detail of 0, and always counts.
      if (detail === 0 || !pressedBeside) {
        onPick(index);
      }
    });
    return button;
  }

  /** The icons that v1 draws on a choice; undefined for any other name. */
  function createIcon(icon: string): HTMLElement | undefined {
    if (icon === "check") {
      const checkmark = createPicture("dialogue-icon");
      checkmark.src = url("sprites/ui/checkmark.png");
      return checkmark;
    }
    if (icon === "cross") {
      const cross = document.createElement("span");
      cross.className = "dialogue-icon dialogue-cross";
      return cross;
    }
    return undefined;
  }

  return {
    element,
    show(state) {
      showPortrait(state.npc, state.face() ?? NEUTRAL_FACE);
      setText(name, t(state.nameKey()));
      setText(text, state.text());
      showChoices(state.choices());
      const highlighted = state.highlighted();
      buttons.forEach((button, i) =>
        button.classList.toggle(
          "dialogue-choice-highlighted",
          i === highlighted,
        ),
      );
    },
  };
}

/** Where the villager's portrait is: the neutral one for a face without any. */
function portraitUrl(url: AssetUrl, npc: string, face: string): string {
  try {
    return url(`sprites/portraits/${npc}_${face}.png`);
  } catch (error) {
    if (!(error instanceof AssetError) || face === NEUTRAL_FACE) {
      throw error;
    }
    return portraitUrl(url, npc, NEUTRAL_FACE);
  }
}

/** Leaves a text that stays the same alone, so that the page is not laid out. */
function setText(part: HTMLElement, text: string) {
  if (part.textContent !== text) {
    part.textContent = text;
  }
}

function createPart(className: string, ...children: Node[]): HTMLElement {
  const part = document.createElement("div");
  part.className = className;
  part.append(...children);
  return part;
}

/** Makes a picture without a name: the text beside it says what it shows. */
function createPicture(className: string): HTMLImageElement {
  const picture = document.createElement("img");
  picture.className = className;
  picture.alt = "";
  return picture;
}
