// @vitest-environment happy-dom
import { expect, it } from "vitest";
import type { LivePreferences } from "../rules/settings/preferences";
import { createSettingsView } from "./settingsView";

const defaults: LivePreferences = {
  sound: true,
  readAloud: true,
  controls: "tap",
  peaceful: false,
  maxPixelRatio: 1.5,
};

const strings: Record<string, string> = {
  "ui.settings.title": "Inställningar",
  "ui.settings.close": "Stäng",
  "ui.settings.sound": "Ljud",
  "ui.settings.read_aloud": "Uppläsning",
  "ui.settings.joystick": "Styrspak",
  "ui.settings.peaceful": "Fredligt",
  "ui.settings.sharpness": "Skärpa",
  "ui.settings.lang.sv": "Svenska",
  "ui.settings.lang.en": "English",
};

/** The settings of a game in Swedish on the page, and what they have reported. */
function openSettings() {
  const changes: LivePreferences[] = [];
  const languages: string[] = [];
  const closed: string[] = [];
  const view = createSettingsView({
    url: (path) => path,
    t: (key) => strings[key],
    lang: "sv",
    onChange(next) {
      changes.push(next);
      view.show(next);
    },
    onLang: (lang) => languages.push(lang),
    onClose: () => closed.push("closed"),
  });
  document.body.replaceChildren(view.element);
  view.show(defaults);

  const buttons = () => [...view.element.querySelectorAll("button")];
  const nameOf = (button: HTMLButtonElement) =>
    button.getAttribute("aria-label") ?? button.textContent;
  function tap(name: string) {
    const button = buttons().find((button) => nameOf(button) === name);
    if (!button) {
      throw new Error(`The settings have no button "${name}"`);
    }
    button.click();
  }
  /** The names of the buttons that show as on or chosen. */
  const pressed = () =>
    buttons()
      .filter((button) => button.getAttribute("aria-pressed") === "true")
      .map(nameOf);
  return { view, changes, languages, closed, tap, pressed };
}

it.each<{ name: string; want: LivePreferences; pressed: string[] }>([
  {
    name: "Ljud",
    want: { ...defaults, sound: false },
    pressed: ["Uppläsning", "1,5×", "Svenska"],
  },
  {
    name: "Uppläsning",
    want: { ...defaults, readAloud: false },
    pressed: ["Ljud", "1,5×", "Svenska"],
  },
  {
    name: "Styrspak",
    want: { ...defaults, controls: "pad" },
    pressed: ["Ljud", "Uppläsning", "Styrspak", "1,5×", "Svenska"],
  },
  {
    name: "Fredligt",
    want: { ...defaults, peaceful: true },
    pressed: ["Ljud", "Uppläsning", "Fredligt", "1,5×", "Svenska"],
  },
  {
    name: "2×",
    want: { ...defaults, maxPixelRatio: 2 },
    pressed: ["Ljud", "Uppläsning", "2×", "Svenska"],
  },
])(
  "tapping $name changes only that setting, and shows it",
  ({ name, want, pressed: wantPressed }) => {
    const { changes, closed, tap, pressed } = openSettings();

    tap(name);

    expect(changes).toEqual([want]);
    expect(pressed()).toEqual(wantPressed);
    expect(closed).toEqual([]);
  },
);

it("tapping a switch twice puts it back", () => {
  const { changes, tap } = openSettings();

  tap("Styrspak");
  tap("Styrspak");

  expect(changes.at(-1)).toEqual(defaults);
});

it("closes on the close button, outside the panel and on Esc, and changes nothing", () => {
  const { view, changes, languages, closed, tap } = openSettings();

  view.element.querySelector<HTMLElement>(".panel")?.click();
  expect(closed).toHaveLength(0);

  tap("Stäng");
  expect(closed).toHaveLength(1);

  view.element.click();
  expect(closed).toHaveLength(2);

  view.element.dispatchEvent(
    new KeyboardEvent("keydown", { code: "Escape", bubbles: true }),
  );
  expect(closed).toHaveLength(3);
  expect(changes).toEqual([]);
  expect(languages).toEqual([]);
});
