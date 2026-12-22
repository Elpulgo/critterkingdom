import type { Vec } from "../rules/geom/geom";
import { PAD_RADIUS, type PadPicture } from "../rules/input/pointers";

/** The radius of the knob, in CSS pixels. */
const KNOB_RADIUS = 28;

/** The outline of v1's joystick pictures, slate blue in docs/ART-BIBLE.md. */
const OUTLINE_COLOR = "#5a6988";

export interface Joystick {
  /** The element to put on the page, after the canvas so that it is on top. */
  readonly element: HTMLElement;
  /** Shows the joystick where a finger steers, or hides it without a pad. */
  update(pad: PadPicture | undefined): void;
}

/**
 * Makes the picture of the floating joystick: a ring where the finger landed and
 * a knob that follows it. It starts hidden.
 */
export function createJoystick(): Joystick {
  const element = document.createElement("div");
  Object.assign(element.style, {
    position: "fixed",
    inset: "0",
    opacity: "0.8",
    // Lets every touch through to the canvas below, also on the ring and the
    // knob, which inherit it.
    pointerEvents: "none",
  });
  element.hidden = true;

  const ring = createCircle(PAD_RADIUS);
  // A white band with an outline on its inner edge too.
  ring.style.boxShadow = `inset 0 0 0 8px white, inset 0 0 0 11px ${OUTLINE_COLOR}`;
  const knob = createCircle(KNOB_RADIUS);
  knob.style.background = "white";
  element.append(ring, knob);

  return {
    element,
    update(pad) {
      element.hidden = !pad;
      if (pad) {
        placeCircle(ring, pad.centre, PAD_RADIUS);
        placeCircle(knob, pad.knob, KNOB_RADIUS);
      }
    },
  };
}

/** Makes an outlined circle; the outline is inside the radius. */
function createCircle(radius: number): HTMLElement {
  const circle = document.createElement("div");
  Object.assign(circle.style, {
    position: "absolute",
    top: "0",
    left: "0",
    boxSizing: "border-box",
    width: `${2 * radius}px`,
    height: `${2 * radius}px`,
    border: `3px solid ${OUTLINE_COLOR}`,
    borderRadius: "50%",
  });
  return circle;
}

function placeCircle(circle: HTMLElement, centre: Vec, radius: number) {
  circle.style.transform = `translate(${centre.x - radius}px, ${centre.y - radius}px)`;
}
