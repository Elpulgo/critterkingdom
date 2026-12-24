import {
  cleanName,
  MAX_NAME_LENGTH,
  PRESET_NAMES,
  SPECIES,
} from "../rules/avatar/avatar";
import { type Coat, coatsOf } from "../rules/avatar/coats";
import type { Slot } from "../rules/save/slots";
import type { FilledSlot, Title } from "../rules/title/title";
import {
  createClickButton,
  createPart,
  createPicture,
  createSpan,
  iconUrl,
  ignoreStrayClicks,
} from "./parts";
import type { GameScreen } from "./screens";
import { type AssetUrl, cssColor } from "./theme";

export interface TitleViewOptions {
  /** Tells where the browser can fetch the pictures. */
  url: AssetUrl;
  /** Looks up a text by its string-table key, in the player's language. */
  t: (key: string) => string;
  /** Called when the player presses Continue. */
  onContinue: () => void;
  /** Called with the number of the save slot that the player picks. */
  onSlot: (number: number) => void;
  /** Called with the id of the species that the player picks. */
  onSpecies: (id: string) => void;
  /** Called with the id of the coat that the player picks. */
  onColour: (coatId: string) => void;
  /** Called when the player presses the arrow to the next step. */
  onNext: () => void;
  /** Called with the preset name that the player picks. */
  onName: (name: string) => void;
  /** Called with the text in the name field, as typed, when it is confirmed. */
  onTypedName: (text: string) => void;
  /** Called when the player presses the arrow to the step before. */
  onBack: () => void;
  /** Called when the player presses the gear on the first screen. */
  onSettings: () => void;
}

/** What the view shows of a Title. */
export type TitleState = Pick<
  Title,
  "screen" | "slots" | "continueSlot" | "species" | "coat"
>;

/** The title: Continue and the save slots, and the steps to a new critter. */
export interface TitleView extends GameScreen {
  /** Shows the screen that the title is on; call it after every tap. */
  show(state: TitleState): void;
}

/** A button that can be the selected one of its screen. */
interface Choice {
  readonly id: string;
  readonly button: HTMLButtonElement;
}

/**
 * Makes the title's view. It only reports what is tapped: the caller passes that
 * on to the Title, and shows it again. Its element fills the screens layer and
 * leaves the middle free on the steps to a new critter, for the critter in the
 * scene behind it. It is empty before the first show.
 *
 * Every button here waits for the click instead of the finger going down: a tap
 * that changes the screen would otherwise end on a button of the next one.
 */
export function createTitleView({
  url,
  t,
  onContinue,
  onSlot,
  onSpecies,
  onColour,
  onNext,
  onName,
  onTypedName,
  onBack,
  onSettings,
}: TitleViewOptions): TitleView {
  const element = createPart("title");
  // It opens when the game has loaded, and a finger can be down then.
  ignoreStrayClicks(element);
  let shownScreen: TitleState["screen"] | undefined;
  let choices: readonly Choice[] = [];

  /** An arrow that points on, or back when ui.css mirrors it. */
  function createArrow(): HTMLImageElement {
    const arrow = createPicture("title-arrow");
    arrow.src = url("sprites/ui/arrow_next.png");
    return arrow;
  }

  function createHeading(key: string): HTMLElement {
    return createPart("title-heading panel", createSpan("", t(key)));
  }

  /** The bar on top of a step: the way back, and what the step asks. */
  function createStepHeader(headingKey: string): HTMLElement {
    const back = createClickButton("title-back", onBack, createArrow());
    back.setAttribute("aria-label", t("ui.title.back"));
    return createPart("title-header", back, createHeading(headingKey));
  }

  function createNext(): HTMLButtonElement {
    const next = createClickButton("title-next", onNext, createArrow());
    next.setAttribute("aria-label", t("ui.title.next"));
    return next;
  }

  function createFirstScreen({ slots, continueSlot }: TitleState): Node[] {
    const logo = createPicture("title-logo");
    logo.src = url("sprites/ui/logo.png");
    const heading = createHeading("ui.title");
    heading.prepend(logo);

    const main = createPart("title-main");
    if (continueSlot) {
      const name = createSpan("title-continue-name", nameOf(continueSlot));
      const play = createSpan("title-play", t("ui.title.continue"));
      play.prepend(createArrow());
      main.append(createClickButton("title-continue", onContinue, name, play));
    }
    main.append(createPart("title-slots", ...slots.map(createSlot)));

    const gear = createPicture("title-gear");
    gear.src = iconUrl(url, "gear");
    const settings = createClickButton("title-settings", onSettings, gear);
    settings.setAttribute("aria-label", t("ui.settings.title"));
    return [createPart("title-header", heading, settings), main];
  }

  function createSlot(slot: Slot): HTMLButtonElement {
    const pick = () => onSlot(slot.number);
    switch (slot.state) {
      case "filled":
        return createClickButton("title-slot", pick, createLabel(nameOf(slot)));
      case "empty":
        return createClickButton(
          "title-slot",
          pick,
          createSpan("title-plus"),
          createLabel(t("ui.title.new_game")),
        );
      case "unreadable": {
        const button = createClickButton(
          "title-slot",
          pick,
          createLabel(t("ui.title.unreadable_slot")),
        );
        button.disabled = true;
        return button;
      }
    }
  }

  function createSpeciesScreen(): Node[] {
    choices = SPECIES.map((id) => ({
      id,
      button: createClickButton(
        "title-choice",
        () => onSpecies(id),
        createLabel(t(`ui.title.species.${id}`)),
      ),
    }));
    return [
      createStepHeader("ui.title.pick_species"),
      createPart("title-species", ...choices.map(({ button }) => button)),
      createNext(),
    ];
  }

  function createColourScreen({ species }: TitleState): Node[] {
    choices = coatsOf(species).map((coat) => ({
      id: coat.id,
      button: createCoatButton(coat),
    }));
    return [
      createStepHeader("ui.title.pick_colour"),
      createPart("title-coats", ...choices.map(({ button }) => button)),
      createNext(),
    ];
  }

  function createCoatButton({ id, fur, outline }: Coat): HTMLButtonElement {
    const swatch = createSpan("title-swatch");
    swatch.style.backgroundColor = cssColor(fur);
    swatch.style.borderColor = cssColor(outline);
    const button = createClickButton(
      "title-choice title-coat",
      () => onColour(id),
      swatch,
    );
    button.setAttribute("aria-label", t(`ui.title.colour.${id}`));
    return button;
  }

  function createNameScreen(): Node[] {
    const field = document.createElement("input");
    field.type = "text";
    field.className = "title-name-field";
    field.maxLength = MAX_NAME_LENGTH;
    field.placeholder = t("ui.title.type_name");
    field.setAttribute("aria-label", t("ui.title.type_name"));
    field.autocomplete = "off";
    field.spellcheck = false;

    const confirm = document.createElement("button");
    confirm.type = "submit";
    confirm.className = "title-confirm button";
    confirm.textContent = t("ui.title.continue");

    // A form, so that Enter in the field and the tablet's keyboard confirm too.
    const form = document.createElement("form");
    form.className = "title-type-name";
    form.append(field, confirm);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      onTypedName(field.value);
    });

    const names = PRESET_NAMES.map((name) =>
      createClickButton("title-name", () => onName(name), createLabel(name)),
    );
    return [
      createStepHeader("ui.title.pick_name"),
      form,
      createPart("title-names", ...names),
    ];
  }

  function createScreen(state: TitleState): Node[] {
    switch (state.screen) {
      case "home":
      case "slots":
        return createFirstScreen(state);
      case "species":
        return createSpeciesScreen();
      case "colour":
        return createColourScreen(state);
      case "name":
        return createNameScreen();
    }
  }

  return {
    element,
    show(state) {
      // The same screen stays, so that the button just pressed keeps the focus.
      if (state.screen !== shownScreen) {
        const hadFocus = element.contains(document.activeElement);
        shownScreen = state.screen;
        choices = [];
        element.replaceChildren(...createScreen(state));
        if (hadFocus) {
          // Tab then goes on from the start of the new screen.
          element.focus();
        }
      }
      const selected = state.screen === "species" ? state.species : state.coat;
      for (const { id, button } of choices) {
        button.setAttribute("aria-pressed", String(id === selected));
      }
    },
  };
}

/**
 * The name of the critter in a slot. One from a game that began without the
 * title has none, and gets the name that an empty name field gives.
 */
function nameOf({ critter }: FilledSlot): string {
  return cleanName(critter.name);
}

function createLabel(text: string): HTMLSpanElement {
  return createSpan("title-label", text);
}
