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

/** An upright cone with a round tip, standing on the origin. */
export function cone(
  radius: number,
  height: number,
  depth: number,
): BufferGeometry {
  const profile = [
    [1, 0],
    [0.85, 0.4],
    [0.5, 0.87],
    [0, 1],
  ].map(([across, up]) => new Vector2(across * radius, up * height));
  return new LatheGeometry(profile, 7).scale(1, 1, depth);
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
}

/** An ear with a blunt tip, in another colour on the inside. */
export function ear(
  bone: string,
  { at, color, inside, lean, scale = [1, 1, 1] }: EarOptions,
): Piece[] {
  const place = (geometry: BufferGeometry) =>
    geometry
      .scale(...scale)
      .rotateZ(MathUtils.degToRad(lean))
      .translate(...at);
  return [
    piece(bone, place(cone(0.2, 0.62, 0.55)), color),
    piece(bone, place(cone(0.13, 0.4, 0.4).translate(0, 0.13, 0.075)), inside),
  ];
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
    geometry
      .scale(...scale)
      .rotateX(MathUtils.degToRad(up))
      .rotateY(MathUtils.degToRad(-aside))
      .translate(...at);
  return [
    piece(bone, place(ball(2, [0.2, 0.2, 0.36], [0, 0, -0.34])), color),
    piece(bone, place(ball(1, [0.16, 0.16, 0.18], [0, 0, -0.6])), tip),
  ];
}

/**
 * The eyes of every face, on the bones `eyes` and `eyes_happy`: two open ink
 * eyes, each with a white dot near its top-left, and two ink arcs for a happy
 * face. The point is the middle of the eye on the viewer's right; the other one
 * mirrors it. Give both bones a pivot at the height of the eyes.
 */
export function eyes([right, y, z]: Triple): Piece[] {
  return [-right, right].flatMap((x) => [
    piece("eyes", ball(1, [0.085, 0.11, 0.05], [x, y, z]), PALETTE.ink),
    piece(
      "eyes",
      ball(0, [0.035, 0.035, 0.02], [x - 0.03, y + 0.05, z + 0.045]),
      PALETTE.white,
    ),
    piece("eyes_happy", happyEye([x, y, z]), PALETTE.ink),
  ]);
}

/** An arc that is open below, turned a little aside as the face is there. */
function happyEye([x, y, z]: Triple): BufferGeometry {
  return new TorusGeometry(0.075, 0.025, 3, 4, Math.PI)
    .rotateY(Math.sign(x) * MathUtils.degToRad(23))
    .translate(x, y - 0.035, z + 0.02);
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
 * colours of the pieces that name one of its own.
 */
export function mergePieces(
  pieces: readonly Piece[],
  boneIndex: (bone: string) => number,
  coat: CoatColors,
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
  coat: CoatColors,
) {
  // Primitives differ in having an index, and only alike ones can merge.
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute("uv");
  const { count } = flat.getAttribute("position");
  const corners = Array.from({ length: count }, (_, corner) => corner);
  // Color turns the hex number into the linear values three.js lights with.
  const rgb = new Color(
    typeof color === "string" ? coat[color] : color,
  ).toArray();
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
