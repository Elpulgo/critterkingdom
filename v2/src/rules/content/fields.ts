/**
 * Reads typed fields from one object of a parsed data file. An absent field, or
 * one that is null, gives an empty value: "", false or an object without
 * fields. A field of another JSON type throws an error that names it.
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

  text(name: string): string {
    const value = this.values[name] ?? "";
    if (typeof value !== "string") {
      throw this.wrongType(name, "a string");
    }
    return value;
  }

  flag(name: string): boolean {
    const value = this.values[name] ?? false;
    if (typeof value !== "boolean") {
      throw this.wrongType(name, "a boolean");
    }
    return value;
  }

  object(name: string): Fields {
    const value = this.values[name] ?? {};
    if (typeof value !== "object" || Array.isArray(value)) {
      throw this.wrongType(name, "an object");
    }
    return new Fields(value, this.owner, `${this.path}${name}.`);
  }

  private wrongType(name: string, want: string): Error {
    const kind = kindOf(this.values[name]);
    return new Error(
      `${this.owner}: field "${this.path}${name}" is ${kind}, want ${want}`,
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
