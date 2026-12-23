import { Rect, Vec } from "../rules/geom/geom";

/** As many characters as the whole game has. */
const MOST_FOXES = 30;

/** What a developer can change by editing the art spike page's URL. */
export interface ArtSpikeSettings {
  /** How many foxes to show. */
  readonly count: number;
}

/**
 * Reads the settings from the query part of a URL: `?count=30` shows 30 foxes,
 * and anything but a whole number from 1 to 30 gives 1.
 */
export function readArtSpikeSettings(search: string): ArtSpikeSettings {
  const count = Number(new URLSearchParams(search).get("count"));
  const allowed = Number.isInteger(count) && count >= 1 && count <= MOST_FOXES;
  return { count: allowed ? count : 1 };
}

/**
 * Spreads foxes evenly over an area in rows, about as far apart to the side as
 * from row to row. One fox stands in the middle.
 */
export function foxPlaces(count: number, { min, max }: Rect): Vec[] {
  const width = max.x - min.x;
  const depth = max.y - min.y;
  const perRow = Math.max(1, Math.round(Math.sqrt((count * width) / depth)));
  const rows = Math.ceil(count / perRow);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / perRow);
    // The last row may have fewer, which then stand further apart.
    const inRow = Math.min(perRow, count - row * perRow);
    return new Vec(
      min.x + (((i % perRow) + 0.5) / inRow) * width,
      min.y + ((row + 0.5) / rows) * depth,
    );
  });
}
