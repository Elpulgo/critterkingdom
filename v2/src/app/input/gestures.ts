/**
 * Stops the browser's own long-press menu on the canvas, and pinch zoom in older
 * versions of Safari that ignore the page's `touch-action`. The CSS in index.html
 * stops the other gestures.
 */
export function guardCanvas(canvas: EventTarget): void {
  for (const type of ["contextmenu", "gesturestart"]) {
    canvas.addEventListener(type, (event) => event.preventDefault());
  }
}
