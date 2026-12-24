import { PRESET_NAMES, SPECIES, cleanName } from "../avatar/avatar";
import { coatsOf } from "../avatar/coats";
import type { Critter } from "../save/save";
import { readSettings, writeSettings } from "../save/settings";
import { readSlots, slotKey } from "../save/slots";
import type { Slot } from "../save/slots";
import { writeSave } from "../save/store";
import type { Store } from "../save/store";

/** One page of the title. */
export type TitleScreen =
  /** Continue and the save slots; the first screen when a slot is filled. */
  | "home"
  /** The save slots without Continue; the first screen when none is filled. */
  | "slots"
  /** Which species the new critter is. */
  | "species"
  /** Which coat the new critter has. */
  | "colour"
  /** What the new critter is called: a preset name or a typed one. */
  | "name";

/** A slot with a save that reads back. */
export type FilledSlot = Extract<Slot, { state: "filled" }>;

/** The game to start. */
export interface TitleResult {
  /** The slot to play, 1 to SLOT_COUNT. */
  readonly slot: number;
  /** The critter played in it. */
  readonly critter: Critter;
  /**
   * What the store threw while the choice was being saved, to log; empty when
   * all of it was saved. The game starts either way.
   */
  readonly saveErrors: readonly unknown[];
}

/**
 * The rules of the title: which screen is up, what each button does and what is
 * saved. Drawing it is up to the caller. An action that does not fit the screen,
 * or that picks something not on offer, changes nothing, and neither does any
 * action once there is a result.
 *
 * It writes to the store only when a game starts: a new critter to its slot, and
 * the slot to the device settings as the one played last. No action throws. A
 * slot that cannot be read is never written.
 */
export class Title {
  /** What each slot held when the title opened, in slot order. */
  readonly slots: readonly Slot[];
  /** The slot that Continue starts; absent when Continue is not offered. */
  readonly continueSlot?: FilledSlot;
  /**
   * Why the device settings could not be read, to log. The title then goes by
   * the default ones.
   */
  readonly settingsError?: unknown;

  private readonly firstScreen: "home" | "slots";
  private currentScreen: TitleScreen;
  /** The empty slot the new critter is for, once one is picked. */
  private newSlot?: number;
  private selectedSpecies: string = SPECIES[0];
  private selectedCoat: string = firstCoatOf(SPECIES[0]);
  private started?: TitleResult;

  constructor(private readonly store: Store) {
    const { settings, error } = readSettings(store);
    this.settingsError = error;
    this.slots = readSlots(store);
    this.continueSlot = slotToContinue(this.slots, settings.lastSlot);
    this.firstScreen = this.continueSlot ? "home" : "slots";
    this.currentScreen = this.firstScreen;
  }

  /** The screen that is up. */
  get screen(): TitleScreen {
    return this.currentScreen;
  }

  /** The new critter's species, the first one until another is picked. */
  get species(): string {
    return this.selectedSpecies;
  }

  /** The id of the new critter's coat, always one that its species offers. */
  get coat(): string {
    return this.selectedCoat;
  }

  /** The game to start; absent while the title is still up. */
  get result(): TitleResult | undefined {
    return this.started;
  }

  /** Starts the slot of continueSlot. */
  continue(): void {
    if (this.isOn("home") && this.continueSlot) {
      this.start(this.continueSlot.number, this.continueSlot.critter);
    }
  }

  /**
   * Starts a filled slot with its saved critter, or moves on to the species for
   * a new critter in an empty one.
   */
  pickSlot(number: number): void {
    if (!this.isOn("home", "slots")) {
      return;
    }
    const slot = this.slots.find((slot) => slot.number === number);
    if (slot?.state === "filled") {
      this.start(slot.number, slot.critter);
    } else if (slot?.state === "empty") {
      this.newSlot = slot.number;
      this.currentScreen = "species";
    }
  }

  /**
   * Selects one of SPECIES. The selected coat is kept when the species offers it
   * too, or else replaced by the species' first one.
   */
  pickSpecies(id: string): void {
    if (!this.isOn("species") || !SPECIES.some((species) => species === id)) {
      return;
    }
    this.selectedSpecies = id;
    if (!offersCoat(id, this.selectedCoat)) {
      this.selectedCoat = firstCoatOf(id);
    }
  }

  /** Selects one of the coats of the selected species. */
  pickColour(coatId: string): void {
    if (this.isOn("colour") && offersCoat(this.selectedSpecies, coatId)) {
      this.selectedCoat = coatId;
    }
  }

  /** Moves on from the species to the colour, and from there to the name. */
  next(): void {
    if (this.isOn("species")) {
      this.currentScreen = "colour";
    } else if (this.isOn("colour")) {
      this.currentScreen = "name";
    }
  }

  /** Names the new critter with one of PRESET_NAMES, and starts its game. */
  pickName(name: string): void {
    if (PRESET_NAMES.includes(name)) {
      this.confirm(name);
    }
  }

  /** Names the new critter with a typed text, by cleanName, and starts its game. */
  typeName(text: string): void {
    this.confirm(cleanName(text));
  }

  /**
   * Goes back one step in making a new critter; from the species to the screen
   * the title opened on. What has been selected stays selected.
   */
  back(): void {
    if (this.isOn("name")) {
      this.currentScreen = "colour";
    } else if (this.isOn("colour")) {
      this.currentScreen = "species";
    } else if (this.isOn("species")) {
      this.currentScreen = this.firstScreen;
    }
  }

  /** Whether one of the screens is up and no game has been started. */
  private isOn(...screens: readonly TitleScreen[]): boolean {
    return !this.started && screens.includes(this.currentScreen);
  }

  /** Saves the new critter in its slot and starts its game. */
  private confirm(name: string): void {
    const slot = this.newSlot;
    if (!this.isOn("name") || slot === undefined) {
      return;
    }
    const critter: Critter = {
      name,
      species: this.selectedSpecies,
      colour: this.selectedCoat,
    };
    const saveErrors = errorsOf(() =>
      writeSave(this.store, slotKey(slot), { critter, preset: "" }),
    );
    this.start(slot, critter, saveErrors);
  }

  /** Remembers the slot as the one played last, and gives the result. */
  private start(
    slot: number,
    critter: Critter,
    earlierErrors: readonly unknown[] = [],
  ): void {
    const settingsErrors = errorsOf(() => {
      // Read again, because the settings on the title can change the language.
      const { lang } = readSettings(this.store).settings;
      writeSettings(this.store, { lang, lastSlot: slot });
    });
    this.started = {
      slot,
      critter,
      saveErrors: [...earlierErrors, ...settingsErrors],
    };
  }
}

/** The slot played last when it is filled, or else the first filled one. */
function slotToContinue(
  slots: readonly Slot[],
  lastSlot: number,
): FilledSlot | undefined {
  const filled = slots.filter((slot) => slot.state === "filled");
  return filled.find(({ number }) => number === lastSlot) ?? filled[0];
}

function firstCoatOf(species: string): string {
  return coatsOf(species)[0].id;
}

function offersCoat(species: string, coatId: string): boolean {
  return coatsOf(species).some(({ id }) => id === coatId);
}

/** Runs a write to the store and gives what it threw, if anything. */
function errorsOf(write: () => void): readonly unknown[] {
  try {
    write();
    return [];
  } catch (error) {
    return [error];
  }
}
