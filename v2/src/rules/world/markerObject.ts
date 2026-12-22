import type { Rect, Vec } from "../geom/geom";
import type { MapObject } from "./tilemap";

/** The area of a marker that must have one. */
export function areaOf(object: MapObject): Rect {
  if (object.w <= 0 || object.h <= 0) {
    throw markerError(
      object,
      `has size ${object.w}x${object.h}; want a rectangle with positive width and height`,
    );
  }
  return object.rect();
}

/** The point in the middle of a rectangle. */
export function centreOf(rect: Rect): Vec {
  return rect.min.add(rect.max).scale(0.5);
}

/** A text property that the marker cannot do without. */
export function requiredText(object: MapObject, property: string): string {
  const text = object.properties.text(property);
  if (!text) {
    throw markerError(object, `has no string property ${property}`);
  }
  return text;
}

/**
 * Notes that object uses key, the name or id that kind says. used holds the
 * object id behind every key so far; throws when key is among them.
 */
export function claim(
  used: Map<string, number>,
  key: string,
  object: MapObject,
  kind: "name" | "id",
): void {
  const first = used.get(key);
  if (first !== undefined) {
    throw markerError(
      object,
      `${kind} "${key}" is already used by object ${first}`,
    );
  }
  used.set(key, object.id);
}

/** An error about a marker that names its object and its type. */
export function markerError(object: MapObject, problem: string): Error {
  return new Error(`objects object ${object.id}: ${object.type} ${problem}`);
}
