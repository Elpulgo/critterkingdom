import type { Vec } from "../rules/geom/geom";

/** Rewriting the text costs frame time too, so it is not done every frame. */
const REWRITE_INTERVAL_MS = 500;

export interface DebugStats {
  framesPerSecond: number;
  frameMs: number;
  /** From opening the page until the title or the start button could be used. */
  readyMs: number | undefined;
  /** From the choice that started the game until its first frame was drawn. */
  firstFrameMs: number | undefined;
  /** What the page has downloaded so far. */
  downloadBytes: number;
  downloadFiles: number;
  /** The memory that JavaScript uses now, where the browser tells it. */
  heapBytes: number | undefined;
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
  /**
   * Reads and shows the stats, unless the text was rewritten under half a second
   * ago.
   */
  update(nowMs: number, readStats: () => DebugStats): void;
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
    update(nowMs, readStats) {
      if (nowMs - lastRewriteMs < REWRITE_INTERVAL_MS) {
        return;
      }
      lastRewriteMs = nowMs;
      const stats = readStats();
      element.textContent = [
        `FPS        ${stats.framesPerSecond.toFixed(0)}`,
        `Frame time ${stats.frameMs.toFixed(1)} ms`,
        `Start      ready ${milliseconds(stats.readyMs)}, first frame ${milliseconds(stats.firstFrameMs)}`,
        `Download   ${(stats.downloadBytes / 1000).toFixed(0)} kB in ${stats.downloadFiles} files`,
        `JS heap    ${megabytes(stats.heapBytes)}`,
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

function megabytes(bytes: number | undefined): string {
  return bytes === undefined ? "n/a" : `${(bytes / 1e6).toFixed(0)} MB`;
}
