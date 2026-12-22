/** Rewriting the text costs frame time too, so it is not done every frame. */
const REWRITE_INTERVAL_MS = 500;

export interface DebugStats {
  framesPerSecond: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
  /** Textures and geometries that are on the GPU now. */
  textures: number;
  geometries: number;
}

export interface DebugOverlay {
  /** The element to put on the page, after the canvas so that it is on top. */
  readonly element: HTMLElement;
  /** Shows the stats, unless the text was rewritten under half a second ago. */
  update(nowMs: number, stats: DebugStats): void;
}

/** Makes the text in the corner that shows how hard the game is working. */
export function createDebugOverlay(): DebugOverlay {
  const element = document.createElement("div");
  Object.assign(element.style, {
    position: "fixed",
    top: "0",
    left: "0",
    padding: "8px",
    color: "white",
    background: "rgb(0 0 0 / 60%)",
    font: "14px/1.4 monospace",
    whiteSpace: "pre",
    // Lets every touch through to the canvas below.
    pointerEvents: "none",
  });
  let lastRewriteMs = -Infinity;

  return {
    element,
    update(nowMs, stats) {
      if (nowMs - lastRewriteMs < REWRITE_INTERVAL_MS) {
        return;
      }
      lastRewriteMs = nowMs;
      element.textContent = [
        `FPS        ${stats.framesPerSecond.toFixed(0)}`,
        `Frame time ${stats.frameMs.toFixed(1)} ms`,
        `Draw calls ${stats.drawCalls}`,
        `Triangles  ${stats.triangles}`,
        `Textures   ${stats.textures}`,
        `Geometries ${stats.geometries}`,
      ].join("\n");
    },
  };
}
