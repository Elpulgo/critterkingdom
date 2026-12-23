/**
 * The parts that the 3D characters are built from. Everything is in world units
 * from the point between the feet: y is up, and the front is towards positive z.
 */
import {
  type BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  Float32BufferAttribute,
  IcosahedronGeometry,
  LatheGeometry,
  MathUtils,
  SphereGeometry,
  TorusGeometry,
  Triangle,
  Uint16BufferAttribute,
  Vector2,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { PALETTE, type PaletteColor } from "../palette";

export type Triple = readonly [x: number, y: number, z: number];

/** The colours that the coat of a playable critter gives. */
export interface CoatColors {
  readonly fur: PaletteColor;
  /** A darker shade of the fur. */
  readonly furDetail: PaletteColor;
}

/** A colour of its own, or the name of one that the coat gives. */
export type PieceColor = PaletteColor | keyof CoatColors;

/** A piece of a character in one flat colour, which moves with one bone. */
export interface Piece {
  readonly bone: string;
  readonly geometry: BufferGeometry;
  readonly color: PieceColor;
  /** How solid each vertex is; all of them are if left out. */
  readonly alphas?: readonly number[];
}

/** How solid the middle of the shadow is, as in v1. */
const SHADOW_ALPHA = 0.235;

/** Keeps the shadow from flickering through the ground, in world units. */
const SHADOW_HEIGHT = 0.01;

/** How far a small eye turns to its side, where a small head curves away. */
const SMALL_EYE_TURN = MathUtils.degToRad(18);

/** Of the arc of a mouth of the usual size, in world units. */
const MOUTH_RADIUS = 0.07;

/** Smaller triangles have no area but for rounding, in square world units. */
const MIN_AREA = 1e-9;

export function piece(
  bone: string,
  geometry: BufferGeometry,
  color: PieceColor,
): Piece {
  return { bone, geometry, color };
}

/** A ball stretched to these radii. The more detail, the more faces. */
export function ball(
  detail: number,
  radii: Triple,
  middle: Triple,
): BufferGeometry {
  return new IcosahedronGeometry(1, detail)
    .scale(...radii)
    .translate(...middle);
}

/** How a shape is turned about the origin, about x first and z last. */
export interface Placing {
  /** In degrees about each axis. */
  readonly turn?: Triple;
  readonly scale?: Triple;
}

/** The shape stretched, then turned, and then moved from the origin to a point. */
export function placed(
  geometry: BufferGeometry,
  at: Triple,
  { turn = [0, 0, 0], scale = [1, 1, 1] }: Placing = {},
): BufferGeometry {
  const [x, y, z] = turn.map(MathUtils.degToRad);
  return geometry
    .scale(...scale)
    .rotateX(x)
    .rotateY(y)
    .rotateZ(z)
    .translate(...at);
}

/**
 * An upright shape that is round about y, standing on the origin. Its outline
 * goes from the bottom to the top, as shares of the radius and the height.
 */
function turned(
  outline: readonly (readonly [across: number, up: number])[],
  radius: number,
  height: number,
  sides = 7,
): BufferGeometry {
  const profile = outline.map(
    ([across, up]) => new Vector2(across * radius, up * height),
  );
  return new LatheGeometry(profile, sides);
}

/** An upright cone with a round tip, standing on the origin. */
export function cone(
  radius: number,
  height: number,
  depth: number,
  sides?: number,
): BufferGeometry {
  const outline = [
    [1, 0],
    [0.85, 0.4],
    [0.5, 0.87],
    [0, 1],
  ] as const;
  return turned(outline, radius, height, sides).scale(1, 1, depth);
}

/** An upright drop with its tip at the top: a flame, or a leaf if it is flat. */
export function drop(
  radius: number,
  height: number,
  depth: number,
): BufferGeometry {
  const outline = [
    [0, 0],
    [0.85, 0.15],
    [1, 0.38],
    [0.5, 0.78],
    [0, 1],
  ] as const;
  return turned(outline, radius, height).scale(1, 1, depth);
}

/**
 * An upright tube, standing on the origin. It has no ends and cannot be seen
 * from the inside, so hide them in other parts or on the ground.
 */
export function tube(
  bottom: number,
  top: number,
  height: number,
  sides?: number,
): BufferGeometry {
  const outline = [
    [bottom, 0],
    [top, 1],
  ] as const;
  return turned(outline, 1, height, sides);
}

/** The upper half of a ball, standing on the origin and open below. */
export function dome(
  radius: number,
  height: number,
  sides: number,
): BufferGeometry {
  const outline = [
    [1, 0],
    [0.92, 0.4],
    [0.64, 0.77],
    [0, 1],
  ] as const;
  return turned(outline, radius, height, sides);
}

/**
 * A round rod that is bent into a ring, or into a part of one. It faces the
 * viewer with its middle at the origin, and goes from the bottom up on the
 * viewer's right.
 */
export function ring(
  radius: number,
  thickness: number,
  sides: number,
  degrees = 360,
): BufferGeometry {
  const arc = MathUtils.degToRad(degrees);
  return new TorusGeometry(radius, thickness / 2, 3, sides, arc).rotateZ(
    -Math.PI / 2,
  );
}

/**
 * A star that faces the viewer, with its middle at the origin and a point at the
 * top. It is thickest in the middle. The inner radius is where two points meet: if
 * it is almost the radius, the star is a disc with a wavy rim.
 */
export function star(
  points: number,
  radius: number,
  inner: number,
  depth: number,
): BufferGeometry {
  // Two flat cones, joined at a rim that goes in and out.
  // They start at a quarter turn, so that a corner is exactly at the top.
  const geometry = new SphereGeometry(1, points * 2, 2, Math.PI / 2).rotateX(
    Math.PI / 2,
  );
  const position = geometry.getAttribute("position");
  for (let vertex = 0; vertex < position.count; vertex++) {
    const [x, y] = [position.getX(vertex), position.getY(vertex)];
    if (Math.hypot(x, y) > 0.5) {
      const corner = Math.round((Math.atan2(x, y) / Math.PI) * points);
      const reach = corner % 2 === 0 ? radius : inner;
      const angle = (corner / points) * Math.PI;
      position.setX(vertex, Math.sin(angle) * reach);
      position.setY(vertex, Math.cos(angle) * reach);
    }
  }
  return geometry.scale(1, 1, depth / 2);
}

/**
 * An upright rod with round ends, with its middle at the origin. The length is
 * that of the straight part between the ends.
 */
export function capsule(radius: number, length: number): BufferGeometry {
  return new CapsuleGeometry(radius, length, 2, 7);
}

export interface EarOptions {
  /** The middle of the ear's foot. */
  readonly at: Triple;
  readonly color: PieceColor;
  readonly inside: PaletteColor;
  /** In degrees; a positive lean is to the viewer's left. */
  readonly lean: number;
  /** Stretches the ear, which is 0.4 wide and 0.62 high if left out. */
  readonly scale?: Triple;
  /** How many sides it has; fewer do for a small critter. */
  readonly sides?: number;
}

/** An ear with a blunt tip, in another colour on the inside. */
export function ear(
  bone: string,
  { at, color, inside, lean, scale = [1, 1, 1], sides }: EarOptions,
): Piece[] {
  const place = (geometry: BufferGeometry) =>
    placed(geometry, at, { turn: [0, 0, lean], scale });
  return [
    piece(bone, place(cone(0.2, 0.62, 0.55, sides)), color),
    piece(
      bone,
      place(cone(0.13, 0.4, 0.4, sides).translate(0, 0.13, 0.075)),
      inside,
    ),
  ];
}

/** The pieces of both sides, made for x = -1 and x = 1. */
export function bothSides(
  build: (side: "left" | "right", x: -1 | 1) => Piece[],
): Piece[] {
  return [...build("left", -1), ...build("right", 1)];
}

export interface TailOptions {
  /** Where the tail leaves the body. */
  readonly at: Triple;
  readonly color: PieceColor;
  readonly tip: PaletteColor;
  /** How far it points up from straight back, in degrees. */
  readonly up: number;
  /** How far it then turns to the viewer's right, in degrees. */
  readonly aside: number;
  /** Stretches the tail, which is 0.4 thick and 0.78 long if left out. */
  readonly scale?: Triple;
}

/** A bushy tail with a tip in another colour. */
export function tail(
  bone: string,
  { at, color, tip, up, aside, scale = [1, 1, 1] }: TailOptions,
): Piece[] {
  // Built straight back along negative z, then turned up and aside.
  const place = (geometry: BufferGeometry) =>
    placed(geometry, at, { turn: [up, -aside, 0], scale });
  return [
    piece(bone, place(ball(2, [0.2, 0.2, 0.36], [0, 0, -0.34])), color),
    piece(bone, place(ball(1, [0.16, 0.16, 0.18], [0, 0, -0.6])), tip),
  ];
}

/**
 * The eyes of every face, on the bones `eyes` and `eyes_happy`: two open ink
 * eyes, each with a white dot near its top-left, and two ink arcs for a happy
 * face. The point is the middle of the eye on the viewer's right; the other one
 * mirrors it. Give both bones a pivot at the height of the eyes. A small critter
 * has eyes of a smaller size, which are only front halves to save triangles.
 */
export function eyes([right, y, z]: Triple, size = 1): Piece[] {
  return [-right, right].flatMap((x) => {
    const place = (geometry: BufferGeometry) =>
      placed(geometry, [x, y, z], { scale: [size, size, size] });
    return [
      piece(
        "eyes",
        place(
          size < 1
            ? halfEye([0.085, 0.11, 0.05]).rotateY(
                Math.sign(x) * SMALL_EYE_TURN,
              )
            : ball(1, [0.085, 0.11, 0.05], [0, 0, 0]),
        ),
        PALETTE.ink,
      ),
      piece(
        "eyes",
        place(ball(0, [0.035, 0.035, 0.02], [-0.03, 0.05, 0.045])),
        PALETTE.white,
      ),
      piece("eyes_happy", place(happyEye(Math.sign(x))), PALETTE.ink),
    ];
  });
}

/**
 * The front half of an eye, as deep as an eye at its middle. Its open back
 * reaches into the head, so that it cannot be seen from the side.
 */
export function halfEye([width, height, depth]: Triple): BufferGeometry {
  const back = 0.8 * depth;
  return dome(1, 1, 7)
    .rotateX(-Math.PI / 2)
    .rotateY(Math.PI)
    .scale(width, height, depth + back)
    .translate(0, 0, -back);
}

/** An arc that is open below, turned a little to its side as the face is there. */
function happyEye(side: number): BufferGeometry {
  return new TorusGeometry(0.075, 0.025, 3, 4, Math.PI)
    .rotateY(side * MathUtils.degToRad(23))
    .translate(0, -0.035, 0.02);
}

/** A small smile around this point, for a face without a muzzle. */
export function smile(
  at: Triple,
  size = 1,
  color: PaletteColor = PALETTE.cocoa,
): Piece {
  const arc = mouthArc(size).rotateX(Math.PI);
  return piece("head", arc.translate(...at), color);
}

/**
 * The mouth of a grumpy face: a pout on the bone `mouth`, and on `mouth_happy` the
 * smile that takes its place on a happy face. The point is the middle of the pout.
 */
export function grumpyMouth(
  [x, y, z]: Triple,
  size: number,
  color: PaletteColor,
): Piece[] {
  const half = (MOUTH_RADIUS * size) / 2;
  return [
    piece("mouth", mouthArc(size).translate(x, y - half, z), color),
    { ...smile([x, y + half, z], size, color), bone: "mouth_happy" },
  ];
}

/** An arc that is open below. */
function mouthArc(size: number): BufferGeometry {
  return new TorusGeometry(MOUTH_RADIUS, 0.018, 3, 4, Math.PI).scale(
    size,
    size,
    size,
  );
}

/**
 * The furrowed brows of a grumpy face, on the bone `brows`. The point is the
 * middle of the one on the viewer's right. Their inner ends are the lower ones.
 */
export function brows(
  [right, y, z]: Triple,
  size: number,
  color: PaletteColor,
): Piece[] {
  const radii: Triple = [0.14 * size, 0.035 * size, 0.04 * size];
  return bothSides((_, x) => [
    piece(
      "brows",
      placed(ball(0, radii, [0, 0, 0]), [x * right, y, z], {
        turn: [0, x * 20, x * 18],
      }),
      color,
    ),
  ]);
}

/** Rosy cheeks. The point is the middle of the one on the viewer's right. */
export function cheeks([right, y, z]: Triple, size = 1): Piece[] {
  const radii: Triple = [0.07 * size, 0.045 * size, 0.04 * size];
  return [-right, right].map((x) =>
    piece("head", ball(0, radii, [x, y, z]), PALETTE.blossomPink),
  );
}

/** A foot around this point, cut off flat where it reaches below the ground. */
export function foot(bone: string, middle: Triple, color: PieceColor): Piece {
  return piece(bone, ball(1, [0.14, 0.1, 0.18], middle), color);
}

/**
 * The soft ellipse under the feet: solid in the middle and clear at the rim. It
 * fades all the way out, so it must be wider than the body to show beside it.
 * List it first, so that the character is drawn over it.
 */
export function groundShadow(
  bone: string,
  radiusX: number,
  radiusZ: number,
): Piece {
  // The first vertex of a CircleGeometry is its middle.
  const geometry = new CircleGeometry(1, 16)
    .rotateX(-Math.PI / 2)
    .scale(radiusX, 1, radiusZ)
    .translate(0, SHADOW_HEIGHT, 0);
  const rim = geometry.getAttribute("position").count - 1;
  return {
    bone,
    geometry,
    color: PALETTE.ink,
    alphas: [SHADOW_ALPHA, ...Array<number>(rim).fill(0)],
  };
}

/**
 * All pieces as one geometry, with the colour and the bone of each vertex. What
 * reaches below the ground is cut off flat, and triangles that nobody can see
 * are left out. `boneIndex` gives a bone's place in the skeleton, and `coat` the
 * colours of the pieces that name one of its own. Without a coat no piece may.
 */
export function mergePieces(
  pieces: readonly Piece[],
  boneIndex: (bone: string) => number,
  coat?: CoatColors,
): BufferGeometry {
  const merged = mergeGeometries(
    pieces.map((each) => paintAndBind(each, boneIndex(each.bone), coat)),
  );
  const position = merged.getAttribute("position");
  for (let vertex = 0; vertex < position.count; vertex++) {
    position.setY(vertex, Math.max(0, position.getY(vertex)));
  }
  return merged.setIndex(visibleCorners(position));
}

/**
 * The vertices of the triangles that can be seen, three for each. The others lie
 * flat on the ground, where only their underside shows, or have no area, as at
 * the tip of a cone.
 */
function visibleCorners(position: BufferGeometry["attributes"][string]) {
  const triangle = new Triangle();
  const { a, b, c } = triangle;
  const corners: number[] = [];
  for (let first = 0; first < position.count; first += 3) {
    triangle.setFromAttributeAndIndices(position, first, first + 1, first + 2);
    if (Math.max(a.y, b.y, c.y) > 0 && triangle.getArea() > MIN_AREA) {
      corners.push(first, first + 1, first + 2);
    }
  }
  return corners;
}

function paintAndBind(
  { geometry, color, alphas }: Piece,
  boneIndex: number,
  coat: CoatColors | undefined,
) {
  // Primitives differ in having an index, and only alike ones can merge.
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute("uv");
  const { count } = flat.getAttribute("position");
  const corners = Array.from({ length: count }, (_, corner) => corner);
  // Color turns the hex number into the linear values three.js lights with.
  const rgb = new Color(paletteColor(color, coat)).toArray();
  const alphaOf = (corner: number) =>
    alphas?.[geometry.index?.getX(corner) ?? corner] ?? 1;
  return flat
    .setAttribute(
      "color",
      new Float32BufferAttribute(
        corners.flatMap((corner) => [...rgb, alphaOf(corner)]),
        4,
      ),
    )
    .setAttribute(
      "skinIndex",
      new Uint16BufferAttribute(
        corners.flatMap(() => [boneIndex, 0, 0, 0]),
        4,
      ),
    )
    .setAttribute(
      "skinWeight",
      new Float32BufferAttribute(
        corners.flatMap(() => [1, 0, 0, 0]),
        4,
      ),
    );
}

function paletteColor(color: PieceColor, coat?: CoatColors): PaletteColor {
  if (typeof color !== "string") {
    return color;
  }
  if (coat === undefined) {
    throw new Error(`a piece is "${color}", but there is no coat`);
  }
  return coat[color];
}
