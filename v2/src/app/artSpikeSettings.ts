import type { AssetManifest } from "../../tools/assets/assetList";
import { Rect, Vec } from "../rules/geom/geom";

/**
 * The ways to make a character that the art spike page compares, in the order
 * they stand on the page: the game's flat sprite, a model built from primitives
 * in code, and a glTF model made in Blender.
 */
export const ART_STYLES = ["sprite", "primitives", "gltf"] as const;

export type ArtStyle = (typeof ART_STYLES)[number];

/** As many characters as the whole game has. */
const MOST_FOXES = 30;

/** What a developer can change by editing the art spike page's URL. */
export interface ArtSpikeSettings {
  readonly styles: readonly ArtStyle[];
  /** How many foxes of each style to show. */
  readonly count: number;
}

/**
 * Reads the settings from the query part of a URL: `?style=sprite` shows only
 * that style, and anything else shows all of them. `?count=30` shows 30 foxes of
 * each style; anything but a whole number from 1 to 30 gives 1.
 */
export function readArtSpikeSettings(search: string): ArtSpikeSettings {
  const params = new URLSearchParams(search);
  const style = ART_STYLES.find((name) => name === params.get("style"));
  const count = Number(params.get("count"));
  const allowed = Number.isInteger(count) && count >= 1 && count <= MOST_FOXES;
  return {
    styles: style ? [style] : ART_STYLES,
    count: allowed ? count : 1,
  };
}

/** Where the model made in Blender goes, as a logical path. */
const GLTF_FOX_PATH = "models/fox.glb";

/**
 * The path of the model made in Blender, to load it from; undefined while the
 * manifest has no such file, because nobody has made it yet.
 */
export function findGltfFox(manifest: AssetManifest): string | undefined {
  return GLTF_FOX_PATH in manifest ? GLTF_FOX_PATH : undefined;
}

/** Cuts an area into this many slots of the same width, from left to right. */
export function slotsOf(area: Rect, count: number): Rect[] {
  const width = (area.max.x - area.min.x) / count;
  return Array.from({ length: count }, (_, i) => {
    const left = area.min.x + i * width;
    return new Rect(
      new Vec(left, area.min.y),
      new Vec(left + width, area.max.y),
    );
  });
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
