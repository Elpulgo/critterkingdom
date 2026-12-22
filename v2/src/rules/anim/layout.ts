import { Fields } from "../content/fields";
import { Rect, Vec } from "../geom/geom";

/** The only view every sheet must have; it is shown for a missing one. */
const DOWN = "down";

/**
 * One piece of a character in one view, in world pixels measured from the
 * character's feet. Y grows downwards, so a part above the feet has a negative
 * y.
 */
export interface Part {
  /** The part's name without the view, such as "head". */
  readonly name: string;
  /** The part's PNG file name in the sheet's folder. */
  readonly image: string;
  /** Where the part's image sits. */
  readonly box: Rect;
  /** The point the part turns and squashes about. */
  readonly pivot: Vec;
}

/** One side of a character. */
export interface View {
  /** "down", "up" or "side". */
  readonly name: string;
  /** In drawing order, back to front. */
  readonly parts: readonly Part[];
}

/** A character's parts across its views. */
export class Layout {
  /** How many drawing pixels make one world pixel. */
  readonly pxPerWorldPixel: number;
  /** The views the sheet has, by name; view() picks the one to show. */
  readonly views: ReadonlyMap<string, View>;
  private readonly down: View;

  /** Throws when there is no down view; parseLayout builds the views. */
  constructor(pxPerWorldPixel: number, views: ReadonlyMap<string, View>) {
    const down = views.get(DOWN);
    if (!down) {
      throw new Error("part sheet has no down view");
    }
    this.pxPerWorldPixel = pxPerWorldPixel;
    this.views = views;
    this.down = down;
  }

  /**
   * The named view. A view the sheet lacks, such as the up or side view of a
   * character drawn only from the front, gives the down view, whose name is
   * then "down".
   */
  view(name: string): View {
    return this.views.get(name) ?? this.down;
  }

  /** Whether any view has the named part. */
  hasPart(name: string): boolean {
    return [...this.views.values()].some(({ parts }) =>
      parts.some((part) => part.name === name),
    );
  }
}

/**
 * Reads a part sheet from the parsed JSON that `make art` writes. Throws on a
 * sheet without a down view, a view with two parts of the same name and a field
 * of the wrong JSON type.
 */
export function parseLayout(json: unknown): Layout {
  const fields = new Fields(json, "part sheet");
  const pxPerWorldPixel = fields.wholeNumber("pxPerWorldPixel");
  const views = fields.object("views");
  return new Layout(
    pxPerWorldPixel,
    new Map(
      views.names().map((name) => [name, readView(name, views.object(name))]),
    ),
  );
}

function readView(name: string, fields: Fields): View {
  const parts = fields.objects("parts").map(readPart);
  const seen = new Set<string>();
  for (const part of parts) {
    if (seen.has(part.name)) {
      throw new Error(
        `part sheet view "${name}" has two parts named "${part.name}"`,
      );
    }
    seen.add(part.name);
  }
  return { name, parts };
}

function readPart(fields: Fields): Part {
  const min = new Vec(fields.number("x"), fields.number("y"));
  const size = new Vec(fields.number("w"), fields.number("h"));
  return {
    name: fields.text("name"),
    image: fields.text("image"),
    box: new Rect(min, min.add(size)),
    pivot: new Vec(fields.number("pivotX"), fields.number("pivotY")),
  };
}
