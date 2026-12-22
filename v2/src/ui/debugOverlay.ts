import type { Vec } from "../rules/geom/geom";

/** Rewriting the text costs frame time too, so it is not done every frame. */
const REWRITE_INTERVAL_MS = 500;

export interface DebugStats {
  framesPerSecond: number;
  frameMs: number;
  /** From opening the page until the start button could be pressed. */
  readyMs: number | undefined;
  /** From the press on the start button until the first frame was drawn. */
  firstFrameMs: number | undefined;
  drawCalls: number;
  triangles: number;
  /** Textures and geometries that are on the GPU now. */
  textures: number;
  geometries: number;
  /** The way the player asked to walk in the last tick. */
  move: Vec;
  /** How often paw and backpack were pressed since the page was opened. */
  pawPresses: number;
  backpackPresses: number;
}

export interface DebugOverlay {
  /** The element to put on the page, after the canvas so that it is on top. */
  readonly element: HTMLElement;
  /** Shows the stats, unless the text was rewritten under half a second ago. */
  update(nowMs: number, stats: DebugStats): void;
}

/**
 * Makes the text in the corner that shows how hard the game is working and what
 * the player asks for.
 */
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
        `Start      ready ${milliseconds(stats.readyMs)}, first frame ${milliseconds(stats.firstFrameMs)}`,
        `Draw calls ${stats.drawCalls}`,
        `Triangles  ${stats.triangles}`,
        `Textures   ${stats.textures}`,
        `Geometries ${stats.geometries}`,
        `Input      move ${stats.move.x.toFixed(2)} ${stats.move.y.toFixed(2)}, paw ${stats.pawPresses}, backpack ${stats.backpackPresses}`,
      ].join("\n");
    },
  };
}

/** A time that is not known yet shows as "-". */
function milliseconds(ms: number | undefined): string {
  return `${ms?.toFixed(0) ?? "-"} ms`;
}
