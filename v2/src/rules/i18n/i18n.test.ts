import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  Catalog,
  type Lang,
  language,
  parseTable,
  setLanguage,
  t,
  use,
} from "./i18n";

const swedish = parseTable({
  "ui.greeting": "Hej!",
  "ui.only_sv": "Bara svenska",
  "ui.empty_sv": "",
  "ui.empty": "",
});

const english = parseTable({
  "ui.greeting": "Hi!",
  "ui.only_en": "Only English",
  "ui.empty_sv": "Empty in Swedish",
  "ui.empty": "",
});

function testCatalog(current: Lang): Catalog {
  return new Catalog(
    new Map([
      ["sv", swedish],
      ["en", english],
    ]),
    current,
  );
}

describe("Catalog", () => {
  it.each<{ name: string; current: Lang; key: string; want: string }>([
    {
      name: "text in the current language is shown",
      current: "sv",
      key: "ui.greeting",
      want: "Hej!",
    },
    {
      name: "text in the current language is shown in English too",
      current: "en",
      key: "ui.greeting",
      want: "Hi!",
    },
    {
      name: "a key missing in Swedish shows the English text",
      current: "sv",
      key: "ui.only_en",
      want: "Only English",
    },
    {
      name: "a key missing in English shows the Swedish text",
      current: "en",
      key: "ui.only_sv",
      want: "Bara svenska",
    },
    {
      name: "an empty Swedish text shows the English text",
      current: "sv",
      key: "ui.empty_sv",
      want: "Empty in Swedish",
    },
    {
      name: "a key in no language shows the key",
      current: "sv",
      key: "ui.typo",
      want: "ui.typo",
    },
    {
      name: "a key empty in every language shows the key",
      current: "en",
      key: "ui.empty",
      want: "ui.empty",
    },
  ])("$name", ({ current, key, want }) => {
    expect(testCatalog(current).t(key)).toBe(want);
  });

  it("changes the text when the language is switched", () => {
    const catalog = testCatalog("sv");
    expect(catalog.t("ui.greeting")).toBe("Hej!");

    catalog.setLanguage("en");

    expect(catalog.language()).toBe("en");
    expect(catalog.t("ui.greeting")).toBe("Hi!");
  });

  it("refuses a language without a table and keeps the current one", () => {
    const catalog = testCatalog("en");

    expect(() => catalog.setLanguage("de" as Lang)).toThrow(
      'no string table for language "de"',
    );

    expect(catalog.language()).toBe("en");
    expect(catalog.t("ui.greeting")).toBe("Hi!");
  });

  it("cannot start in a language without a table", () => {
    expect(() => new Catalog(new Map([["sv", swedish]]), "en")).toThrow(
      'no string table for language "en"',
    );
  });
});

describe("parseTable", () => {
  it.each<{ name: string; json: unknown; want: string }>([
    {
      name: "nested object",
      json: { ui: { greeting: "Hej!" } },
      want: 'key "ui" is an object, want a string',
    },
    {
      name: "number value",
      json: { "ui.count": 3 },
      want: 'key "ui.count" is a number, want a string',
    },
    {
      name: "null value",
      json: { "ui.greeting": null },
      want: 'key "ui.greeting" is null, want a string',
    },
    {
      name: "list value",
      json: { "ui.greeting": ["Hej!"] },
      want: 'key "ui.greeting" is a list, want a string',
    },
    {
      name: "top-level array",
      json: ["Hej!"],
      want: "want a JSON object of key to text, got a list",
    },
    {
      name: "top-level string",
      json: "Hej!",
      want: "want a JSON object of key to text, got a string",
    },
    {
      name: "top-level null",
      json: null,
      want: "want a JSON object of key to text, got null",
    },
  ])("rejects a $name", ({ json, want }) => {
    expect(() => parseTable(json)).toThrow(`parse string table: ${want}`);
  });
});

describe("the installed catalog", () => {
  beforeEach(() => use(undefined));
  afterEach(() => use(undefined));

  it("shows the key before use and the catalog's text after", () => {
    expect(t("ui.greeting")).toBe("ui.greeting");

    use(testCatalog("sv"));
    expect(t("ui.greeting")).toBe("Hej!");

    setLanguage("en");
    expect(language()).toBe("en");
    expect(t("ui.greeting")).toBe("Hi!");
  });
});
