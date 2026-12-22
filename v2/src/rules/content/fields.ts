/** A text in each language; empty where the file has none. */
export interface Translated {
  readonly en: string;
  readonly sv: string;
}

/**
 * Reads typed fields from one object of a parsed data file. An absent field, or
 * one that is null, gives an empty value: "", 0, false, an empty list or an
 * object without fields. A field of another JSON type throws an error that
 * names it.
 */
export class Fields {
  private readonly values: Readonly<Record<string, unknown>>;
  private readonly owner: string;
  private readonly path: string;

  /**
   * owner starts every error message, such as 'item 2 "berry"'. path is where
   * the object is within its owner, such as "name."; empty for the owner
   * itself. Throws when json is not an object.
   */
  constructor(json: unknown, owner: string, path = "") {
    if (typeof json !== "object" || json === null || Array.isArray(json)) {
      throw new Error(`${owner}: want an object, got ${kindOf(json)}`);
    }
    this.values = json as Record<string, unknown>;
    this.owner = owner;
    this.path = path;
  }

  /** The names of the fields, in the key order of the object. */
  names(): string[] {
    return Object.keys(this.values);
  }

  /** Whether the field is present and not null. */
  has(name: string): boolean {
    const value = this.values[name];
    return value !== undefined && value !== null;
  }

  text(name: string): string {
    return this.asText(name, this.values[name]);
  }

  number(name: string): number {
    const value = this.values[name] ?? 0;
    if (typeof value !== "number") {
      throw this.wrongType(name, kindOf(value), "a number");
    }
    return value;
  }

  wholeNumber(name: string): number {
    const value = this.number(name);
    if (!Number.isInteger(value)) {
      throw this.wrongType(name, `${value}`, "a whole number");
    }
    return value;
  }

  flag(name: string): boolean {
    const value = this.values[name] ?? false;
    if (typeof value !== "boolean") {
      throw this.wrongType(name, kindOf(value), "a boolean");
    }
    return value;
  }

  object(name: string): Fields {
    return this.asObject(name, this.values[name] ?? {});
  }

  /** A text in each language, from an object such as {"en": "", "sv": ""}. */
  translated(name: string): Translated {
    const texts = this.object(name);
    return { en: texts.text("en"), sv: texts.text("sv") };
  }

  /** The texts of a list field; a null element is "". */
  texts(name: string): string[] {
    return this.list(name).map((value, index) =>
      this.asText(`${name}[${index}]`, value),
    );
  }

  /** The objects of a list field; a null element is an error. */
  objects(name: string): Fields[] {
    return this.list(name).map((value, index) =>
      this.asObject(`${name}[${index}]`, value),
    );
  }

  /** The elements of a list field as they are in the file, of any type. */
  list(name: string): readonly unknown[] {
    const value = this.values[name] ?? [];
    if (!Array.isArray(value)) {
      throw this.wrongType(name, kindOf(value), "a list");
    }
    return value;
  }

  private asText(name: string, json: unknown): string {
    const value = json ?? "";
    if (typeof value !== "string") {
      throw this.wrongType(name, kindOf(value), "a string");
    }
    return value;
  }

  private asObject(name: string, value: unknown): Fields {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw this.wrongType(name, kindOf(value), "an object");
    }
    return new Fields(value, this.owner, `${this.path}${name}.`);
  }

  private wrongType(name: string, got: string, want: string): Error {
    return new Error(
      `${this.owner}: field "${this.path}${name}" is ${got}, want ${want}`,
    );
  }
}

/** The elements of a data file that is a list; owner names it in the error. */
export function listOf(json: unknown, owner: string): readonly unknown[] {
  if (!Array.isArray(json)) {
    throw new Error(`${owner}: want a list, got ${kindOf(json)}`);
  }
  return json;
}

/** Names the JSON type of a value, with its article, for an error message. */
export function kindOf(value: unknown): string {
  if (value === null) {
    return "null";
  }
  if (Array.isArray(value)) {
    return "a list";
  }
  return typeof value === "object" ? "an object" : `a ${typeof value}`;
}
