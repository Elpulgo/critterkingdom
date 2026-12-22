/**
 * A language of the game. Its value matches the string table's file name,
 * data/strings/<lang>.json. Swedish is the first language, English the second.
 */
export type Lang = "sv" | "en";

/** The texts of one language by key. */
export type StringTable = ReadonlyMap<string, string>;

/**
 * The fixed order in which other languages are tried when a text is missing or
 * empty in the current language.
 */
const FALLBACK_ORDER: readonly Lang[] = ["sv", "en"];

/**
 * Reads a string table from parsed JSON: a flat object of key to text. Throws
 * on anything else, such as nested objects, numbers, null or a list.
 */
export function parseTable(json: unknown): StringTable {
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    throw new Error(
      `parse string table: want a JSON object of key to text, got ${kindOf(json)}`,
    );
  }
  const table = new Map<string, string>();
  for (const [key, value] of Object.entries(json)) {
    if (typeof value !== "string") {
      throw new Error(
        `parse string table: key "${key}" is ${kindOf(value)}, want a string`,
      );
    }
    table.set(key, value);
  }
  return table;
}

/** The string table of each language, and the current language. */
export class Catalog {
  private readonly tables: ReadonlyMap<Lang, StringTable>;
  private current: Lang;

  /** Throws when current, the language to start in, has no table. */
  constructor(tables: ReadonlyMap<Lang, StringTable>, current: Lang) {
    this.tables = new Map(tables);
    this.requireTable(current);
    this.current = current;
  }

  /**
   * The text for key in the current language. When it is missing or empty
   * there, the first non-empty text in Swedish, then English; when no language
   * has it, the key itself.
   */
  t(key: string): string {
    for (const lang of [this.current, ...FALLBACK_ORDER]) {
      const text = this.tables.get(lang)?.get(key);
      if (text) {
        return text;
      }
    }
    return key;
  }

  /** Switches language. Throws, and keeps the current one, without a table. */
  setLanguage(lang: Lang): void {
    this.requireTable(lang);
    this.current = lang;
  }

  language(): Lang {
    return this.current;
  }

  private requireTable(lang: Lang): void {
    if (!this.tables.has(lang)) {
      throw new Error(`no string table for language "${lang}"`);
    }
  }
}

/** The catalog behind the module-level functions; undefined until use. */
let active: Catalog | undefined;

/**
 * Installs the catalog behind the module-level t, setLanguage and language,
 * which game code calls. use(undefined) removes it again.
 */
export function use(catalog: Catalog | undefined): void {
  active = catalog;
}

/** The installed catalog's text for key; the key itself before use. */
export function t(key: string): string {
  return active ? active.t(key) : key;
}

/** Switches the installed catalog's language. Throws before use. */
export function setLanguage(lang: Lang): void {
  if (!active) {
    throw new Error("no string catalog installed");
  }
  active.setLanguage(lang);
}

/** The installed catalog's current language; undefined before use. */
export function language(): Lang | undefined {
  return active?.language();
}

/** Names the JSON type of a value, with its article, for an error message. */
function kindOf(value: unknown): string {
  if (value === null) {
    return "null";
  }
  if (Array.isArray(value)) {
    return "a list";
  }
  return typeof value === "object" ? "an object" : `a ${typeof value}`;
}
