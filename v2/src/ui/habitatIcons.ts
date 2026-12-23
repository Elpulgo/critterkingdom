import { PALETTE, type PaletteColor } from "../render/palette";
import { cssColor } from "./theme";

const SVG = "http://www.w3.org/2000/svg";

/** One element of a drawing: its tag and its attributes. */
type Shape = readonly [tag: string, attributes: Record<string, string>];

/**
 * v1's drawing of each habitat, from the back to the front. As in v1, 0,0 is the
 * middle of the icon and 1 is its radius.
 */
const DRAWINGS: Partial<Record<string, readonly Shape[]>> = {
  // A hill under the sun, with two flowers in the grass.
  meadow: [
    ellipse(0.4, -0.45, 0.28, 0.28, PALETTE.sunnyYellow),
    ellipse(0, 0.5, 0.95, 0.55, PALETTE.meadowGreen),
    ellipse(-0.35, 0.75, 0.65, 0.3, PALETTE.leafGreen),
    ellipse(-0.4, 0.25, 0.13, 0.13, PALETTE.poppyRed),
    ellipse(-0.4, 0.25, 0.05, 0.05, PALETTE.sunnyYellow),
    ellipse(0.3, 0.4, 0.13, 0.13, PALETTE.poppyRed),
    ellipse(0.3, 0.4, 0.05, 0.05, PALETTE.sunnyYellow),
  ],
  // Water with a ripple, and a lily pad with a flower.
  pond: [
    ellipse(0, 0.1, 0.95, 0.7, PALETTE.deepWaterBlue),
    ellipse(0, 0.08, 0.86, 0.62, PALETTE.pondBlue),
    ellipse(-0.3, -0.2, 0.3, 0.08, PALETTE.skyCyan),
    ellipse(0.3, 0.3, 0.34, 0.2, PALETTE.leafGreen),
    ellipse(0.24, 0.22, 0.1, 0.1, PALETTE.orchidPurple),
  ],
  // A round tree in front of a pine.
  woods: [
    area("M.45 -.85 .9 .55H0Z", PALETTE.pineGreen),
    area("M-.3 .05H-.06V.9H-.3Z", PALETTE.barkBrown),
    ellipse(-0.18, -0.2, 0.62, 0.55, PALETTE.leafGreen),
    ellipse(-0.3, -0.35, 0.36, 0.3, PALETTE.meadowGreen),
  ],
  // The sea with a wave, and a shell on the sand.
  beach: [
    ellipse(0, -0.15, 0.95, 0.65, PALETTE.pondBlue),
    line("M-.7 -.25Q-.35 -.5 0 -.25T.7 -.25", PALETTE.white),
    ellipse(0, 0.5, 0.95, 0.45, PALETTE.lightTan),
    ellipse(0.35, 0.55, 0.15, 0.11, PALETTE.poppyRed),
  ],
  // A rock with a dark opening.
  cave: [
    ellipse(0, 0.15, 0.95, 0.8, PALETTE.slateBlue),
    ellipse(-0.25, -0.2, 0.4, 0.3, PALETTE.coolGrey),
    ellipse(0, 0.4, 0.42, 0.5, PALETTE.midnightBlue),
    ellipse(0, 0.85, 0.6, 0.12, PALETTE.slateBlue),
  ],
};

/**
 * Makes the icon of a habitat, such as "pond". The word beside it says what it
 * shows, so it has no name of its own. It is empty for an unknown habitat.
 */
export function createHabitatIcon(
  habitat: string,
  className: string,
): SVGElement {
  const icon = createShape([
    "svg",
    // A little room around the radius, for the hill that reaches below it.
    { class: className, viewBox: "-1.05 -1.05 2.1 2.1", "aria-hidden": "true" },
  ]);
  icon.append(...(DRAWINGS[habitat] ?? []).map(createShape));
  return icon;
}

function createShape([tag, attributes]: Shape): SVGElement {
  const shape = document.createElementNS(SVG, tag) as SVGElement;
  for (const [name, value] of Object.entries(attributes)) {
    shape.setAttribute(name, value);
  }
  return shape;
}

function ellipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: PaletteColor,
): Shape {
  return [
    "ellipse",
    {
      cx: String(cx),
      cy: String(cy),
      rx: String(rx),
      ry: String(ry),
      fill: cssColor(color),
    },
  ];
}

function area(path: string, color: PaletteColor): Shape {
  return ["path", { d: path, fill: cssColor(color) }];
}

function line(path: string, color: PaletteColor): Shape {
  return [
    "path",
    {
      d: path,
      fill: "none",
      stroke: cssColor(color),
      "stroke-width": "0.1",
      "stroke-linecap": "round",
    },
  ];
}
