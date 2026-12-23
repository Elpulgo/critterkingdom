/** The part of a canvas that tells whether the browser has WebGL. */
export interface ContextSource {
  getContext(type: "webgl2"): unknown;
}

/**
 * Whether the browser can draw the game: three.js needs WebGL 2. A canvas keeps
 * the context that it is asked for, so do not pass the one the game draws on.
 */
export function supportsWebGL(
  canvas: ContextSource = document.createElement("canvas"),
): boolean {
  try {
    return Boolean(canvas.getContext("webgl2"));
  } catch {
    // Some browsers throw instead, for example when a setting blocks WebGL.
    return false;
  }
}
