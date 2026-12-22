import { expect, it } from "vitest";
import { guardCanvas } from "./gestures";

it.each([
  ["the long-press menu", "contextmenu"],
  ["pinch zoom in old versions of Safari", "gesturestart"],
])("stops %s on the canvas", (_gesture, type) => {
  const canvas = new EventTarget();
  guardCanvas(canvas);
  const event = new Event(type, { cancelable: true });

  canvas.dispatchEvent(event);

  expect(event.defaultPrevented).toBe(true);
});
