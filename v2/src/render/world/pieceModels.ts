import {
  type BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
} from "three";
import type { PieceKind, PuzzlePiece } from "../../rules/world/puzzle";
import type { GateNeeds } from "../../rules/world/rooms";
import { mushroomColor, PALETTE, type PaletteColor } from "../palette";
import {
  ball,
  box,
  mergeParts,
  type Part,
  part,
  stone,
  trunk,
} from "./modelParts";

/** The kinds of puzzle piece with a model here. MapScene draws the pots. */
export type DrawnPiece = Exclude<PieceKind, "pot">;

/** What has a model here: those puzzle pieces, both closed gates and a shut door of a room. */
export type PieceModel = DrawnPiece | `${GateNeeds}_gate` | "room_door";

/** What the model of a piece depends on; each kind uses only what it needs. */
export interface PieceModelOptions {
  /** How many tiles a door, shallow water or a gate covers from left to right; 1 if left out. */
  readonly width?: number;
  /** How many tiles it covers down the map; 1 if left out. */
  readonly depth?: number;
  /** The name of a mushroom's colour, such as "red". A mushroom needs it. */
  readonly colour?: string;
  /** The names of the colours on a painting, from left to right. */
  readonly colours?: readonly string[];
  /** The place of a step tile in its puzzle, which it shows as dots. */
  readonly order?: number;
  /** Whether a key opens the door, which then shows a keyhole, not a flower. */
  readonly key?: boolean;
}

/** The most planks side by side, however wide a door or a bridge is. */
const MAX_PLANKS = 12;

/**
 * The parts of each model, in world units: one tile is 1 wide. The origin is on
 * the ground, in the middle of what the piece covers.
 */
const MODEL_PARTS: Readonly<
  Record<PieceModel, (options: PieceModelOptions) => Part[]>
> = {
  push_block: () => [
    part(box(0.92, 0.22, 0.92), PALETTE.slateBlue),
    part(box(0.86, 0.72, 0.86), PALETTE.coolGrey),
    ...flower(0.27, PALETTE.paleSlate, PALETTE.slateBlue, (geometry) =>
      geometry.translate(0, 0.72, 0),
    ),
    ...flower(0.2, PALETTE.paleSlate, PALETTE.slateBlue, (geometry) =>
      geometry.rotateX(Math.PI / 2).translate(0, 0.46, 0.43),
    ),
  ],
  // Lower and narrower than a push block, which hides it when it stands on it.
  flower_switch: () => [
    part(disc(0.45, 0.06), PALETTE.coolGrey),
    part(disc(0.35, 0.1), PALETTE.paleSlate),
    ...[-1, 1].map((side) =>
      part(
        stone(0.1)
          .scale(1.3, 0.4, 0.7)
          .translate(side * 0.14, 0.12, 0),
        PALETTE.leafGreen,
      ),
    ),
    part(ball(0.12).scale(1, 1.3, 1).translate(0, 0.2, 0), PALETTE.blossomPink),
  ],
  mushroom: ({ colour = "" }) => [
    part(trunk(0.11, 0.15, 0.4), PALETTE.cream),
    part(cap(0.4, 0.34, 10).translate(0, 0.36, 0), mushroomColor(colour)),
    ...[
      [-0.15, 0.62, 0.17],
      [0.17, 0.58, 0.21],
      [0.06, 0.69, -0.06],
      [-0.27, 0.53, -0.05],
    ].map(([x, y, z]) => part(stone(0.055).translate(x, y, z), PALETTE.white)),
  ],
  painting: ({ colours = [] }) => painting(colours),
  step_tile: ({ order = 1 }) => [
    part(box(0.9, 0.04, 0.9), PALETTE.coolGrey),
    part(box(0.76, 0.07, 0.76), PALETTE.paleSlate),
    ...dots(order),
  ],
  door: ({ width = 1, depth = 1, key = false }) => door(width, depth, key),
  room_door: ({ width = 1, depth = 1 }) => roomDoor(width, depth),
  bramble: () => [
    ...[
      { turn: 0.3, radius: 0.38, x: 0, z: 0.12 },
      { turn: -0.5, radius: 0.34, x: 0.05, z: -0.1 },
      { turn: 1.4, radius: 0.36, x: -0.14, z: 0 },
      { turn: 1.9, radius: 0.32, x: 0.18, z: 0.02 },
    ].map(({ turn, radius, x, z }) =>
      part(
        new TorusGeometry(radius, 0.065, 4, 7, Math.PI)
          .rotateY(turn)
          .translate(x, 0, z),
        PALETTE.pineGreen,
      ),
    ),
    part(stone(0.3).scale(1, 0.8, 1).translate(0, 0.1, 0), PALETTE.deepTeal),
    ...[
      { x: 0, y: 0.4, z: 0.12, lean: 0 },
      { x: 0.24, y: 0.28, z: 0.05, lean: -0.8 },
      { x: -0.27, y: 0.26, z: 0.16, lean: 0.9 },
      { x: -0.1, y: 0.36, z: -0.12, lean: 0.3 },
      { x: 0.15, y: 0.34, z: -0.2, lean: -0.4 },
    ].map(({ x, y, z, lean }) =>
      part(
        new ConeGeometry(0.06, 0.2, 4)
          .translate(0, 0.08, 0)
          .rotateZ(lean)
          .translate(x, y, z),
        PALETTE.pineGreen,
      ),
    ),
    ...[
      [0.2, 0.3, 0.24],
      [-0.16, 0.34, 0.24],
      [0.04, 0.42, -0.06],
      [-0.32, 0.16, -0.08],
    ].map(([x, y, z]) =>
      part(
        stone(0.09).scale(1.3, 0.5, 0.8).translate(x, y, z),
        PALETTE.leafGreen,
      ),
    ),
  ],
  shallow_water: ({ width = 1, depth = 1 }) => [
    part(box(width, 0.04, depth), PALETTE.skyCyan),
    ...middles(depth, Math.round(depth)).map((z, row) =>
      part(
        new PlaneGeometry(width * 0.6, 0.05)
          .rotateX(-Math.PI / 2)
          .translate(width * (row % 2 === 0 ? -0.08 : 0.08), 0.05, z),
        PALETTE.white,
      ),
    ),
  ],
  light_gate: ({ width = 1, depth = 1 }) => [
    ...rockPile().map(({ geometry, color }) =>
      part(geometry.scale(width, 1, depth), color),
    ),
    ...lantern().map(({ geometry, color }) =>
      part(geometry.translate(0, 1.15, 0), color),
    ),
  ],
  quest_gate: ({ width = 1, depth = 1 }) => [
    ...brokenBridge(width, depth),
    ...plank().map(({ geometry, color }) =>
      part(geometry.rotateX(0.7).translate(0, 0.95, 0), color),
    ),
  ],
};

/**
 * One mesh with the model of a piece, which costs one draw call. It has a
 * geometry and a material of its own, so that it can move, hide and glow alone.
 * It casts no shadow: the map's shadows are drawn once, and a piece moves.
 * Throws for a mushroom or painting with a colour that no mushroom has.
 */
export function buildPieceMesh(
  kind: PieceModel,
  options: PieceModelOptions = {},
): Mesh<BufferGeometry, MeshLambertMaterial> {
  const mesh = new Mesh(
    mergeParts(MODEL_PARTS[kind](options)),
    new MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  );
  mesh.name = kind;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * The names of the colours that a painting of the puzzle shows: those of its
 * mushrooms, in the order that solves it.
 */
export function paintingColours(
  pieces: readonly PuzzlePiece[],
  puzzle: string,
): string[] {
  return pieces
    .filter((piece) => piece.kind === "mushroom" && piece.puzzle === puzzle)
    .sort((a, b) => a.order - b.order)
    .map(({ colour }) => colour);
}

/** A picture on an easel, with a small mushroom for each colour. */
function painting(colours: readonly string[]): Part[] {
  const step = 0.8 / colours.length;
  const radius = Math.min(0.15, step * 0.42);
  const parts = [
    ...[-0.28, 0.28].map((x) =>
      part(box(0.07, 0.5, 0.07).translate(x, 0, 0), PALETTE.barkBrown),
    ),
    part(box(0.96, 0.7, 0.06).translate(0, 0.35, 0), PALETTE.barkBrown),
    part(box(0.84, 0.58, 0.02).translate(0, 0.41, 0.03), PALETTE.cream),
    ...colours.flatMap((colour, place) => {
      const x = -0.4 + step * (place + 0.5);
      return [
        part(
          box(radius * 0.6, 0.2, 0.03).translate(x, 0.54, 0.04),
          PALETTE.warmTaupe,
        ),
        part(
          cap(radius, 0.16, 8).scale(1, 1, 0.3).translate(x, 0.7, 0.05),
          mushroomColor(colour),
        ),
      ];
    }),
  ];
  // It leans back a little, towards the camera above.
  return parts.map(({ geometry, color }) =>
    part(geometry.rotateX(-0.2), color),
  );
}

/** As many dots as the order says, in rows of up to three. */
function dots(order: number): Part[] {
  const perRow = 3;
  const rows = Math.ceil(order / perRow);
  return Array.from({ length: order }, (_, dot) => {
    const row = Math.floor(dot / perRow);
    const inRow = Math.min(perRow, order - row * perRow);
    const x = ((dot % perRow) - (inRow - 1) / 2) * 0.22;
    const z = (row - (rows - 1) / 2) * 0.22;
    return part(lying(0.075, 8).translate(x, 0.08, z), PALETTE.cocoa);
  });
}

/** Upright planks between two rails, which reach the rim of what it covers. */
function door(width: number, depth: number, key: boolean): Part[] {
  const planks = middles(width, plankCount(width));
  const plankWidth = width / planks.length;
  const front = depth / 2;
  return [
    ...planks.map((x, index) =>
      part(
        box(plankWidth, index % 2 === 0 ? 1.05 : 1, depth - 0.12)
          // The outer planks stay behind the ends of the rails.
          .scale((width - 0.08) / width, 1, 1)
          .translate((x * (width - 0.08)) / width, 0, 0),
        index % 2 === 0 ? PALETTE.woodBrown : PALETTE.warmTaupe,
      ),
    ),
    ...[0.08, 0.8].map((y) =>
      part(box(width, 0.12, depth).translate(0, y, 0), PALETTE.barkBrown),
    ),
    ...(key
      ? keyhole(front)
      : flower(0.2, PALETTE.blossomPink, PALETTE.marigold, (geometry) =>
          geometry.rotateX(Math.PI / 2).translate(0, 0.5, front - 0.06),
        )),
  ];
}

/** A brass plate with a keyhole, on a door whose front is at this z. */
function keyhole(front: number): Part[] {
  return [
    part(
      box(0.34, 0.42, 0.04).translate(0, 0.29, front - 0.05),
      PALETTE.marigold,
    ),
    part(
      new CircleGeometry(0.075, 8).translate(0, 0.55, front - 0.005),
      PALETTE.ink,
    ),
    part(
      new PlaneGeometry(0.07, 0.16).translate(0, 0.45, front - 0.005),
      PALETTE.ink,
    ),
  ];
}

/**
 * Planks between two stone posts, a little higher than a wall, with a padlock on
 * top. The door stands across the passage, whichever way that runs.
 */
function roomDoor(width: number, depth: number): Part[] {
  const span = Math.max(width, depth);
  const thickness = Math.min(width, depth);
  const post = 0.2;
  const between = span - 2 * post;
  const planks = middles(between, plankCount(between));
  const across = [
    ...[-1, 1].flatMap((side) => {
      const x = (side * (span - post)) / 2;
      return [
        part(box(post, 1.16, thickness).translate(x, 0, 0), PALETTE.coolGrey),
        // Its inner side stands out over the planks.
        part(
          box(post + 0.06, 0.1, thickness).translate(x - side * 0.03, 1.16, 0),
          PALETTE.paleSlate,
        ),
      ];
    }),
    ...planks.map((x, index, { length }) =>
      part(
        box(
          between / length,
          index % 2 === 0 ? 1.12 : 1.07,
          thickness * 0.6,
        ).translate(x, 0, 0),
        index % 2 === 0 ? PALETTE.woodBrown : PALETTE.warmTaupe,
      ),
    ),
    ...[0.15, 0.75].map((y) =>
      part(
        box(between, 0.12, thickness * 0.7).translate(0, y, 0),
        PALETTE.barkBrown,
      ),
    ),
  ];
  return [
    ...across.map(({ geometry, color }) =>
      part(depth > width ? geometry.rotateY(Math.PI / 2) : geometry, color),
    ),
    // It leans back to face the camera above, also on a door seen from its end.
    ...padlock().map(({ geometry, color }) =>
      part(geometry.rotateX(-0.6).translate(0, 1.08, 0.1), color),
    ),
  ];
}

/** A big brass padlock that stands on the origin and faces the viewer. */
function padlock(): Part[] {
  return [
    part(box(0.46, 0.36, 0.16), PALETTE.marigold),
    part(
      new TorusGeometry(0.14, 0.045, 4, 7, Math.PI).translate(0, 0.35, 0),
      PALETTE.warmOchre,
    ),
    part(new CircleGeometry(0.07, 8).translate(0, 0.21, 0.085), PALETTE.cocoa),
    part(
      new PlaneGeometry(0.06, 0.14).translate(0, 0.13, 0.085),
      PALETTE.cocoa,
    ),
  ];
}

/** A heap of boulders that covers one tile. */
function rockPile(): Part[] {
  return [
    ...[
      { x: -0.24, z: 0.23, radius: 0.27 },
      { x: 0.23, z: 0.22, radius: 0.28 },
      { x: -0.22, z: -0.22, radius: 0.28 },
      { x: 0.23, z: -0.23, radius: 0.27 },
    ].map(({ x, z, radius }, turn) =>
      part(
        stone(radius).rotateY(turn).scale(1, 1.2, 1).translate(x, 0.2, z),
        PALETTE.coolGrey,
      ),
    ),
    part(stone(0.32).rotateY(0.5).translate(0, 0.55, -0.02), PALETTE.coolGrey),
    part(stone(0.14).translate(0.05, 0.36, 0.34), PALETTE.paleSlate),
    part(stone(0.13).translate(-0.3, 0.46, 0.04), PALETTE.paleSlate),
  ];
}

/** A lantern of about half a tile high, standing on the origin. */
function lantern(): Part[] {
  return [
    part(trunk(0.2, 0.2, 0.06), PALETTE.cocoa),
    part(trunk(0.17, 0.17, 0.34).translate(0, 0.06, 0), PALETTE.sunnyYellow),
    ...[0, 1, 2].map((post) =>
      part(
        box(0.04, 0.34, 0.04)
          .translate(0, 0.06, 0.16)
          .rotateY((post * 2 * Math.PI) / 3 + Math.PI / 3),
        PALETTE.cocoa,
      ),
    ),
    part(trunk(0.06, 0.17, 0.1).translate(0, 0.4, 0), PALETTE.cocoa),
    part(
      new TorusGeometry(0.08, 0.02, 4, 8).translate(0, 0.56, 0),
      PALETTE.cocoa,
    ),
  ];
}

/** The two ends of a plank bridge down the map, with water between them. */
function brokenBridge(width: number, depth: number): Part[] {
  const end = depth / 3;
  return [
    part(box(width, 0.04, depth), PALETTE.pondBlue),
    ...[-1, 1].flatMap((side) => [
      ...[-0.42, 0.42].map((x) =>
        part(
          box(0.1, 0.42, 0.1).translate(
            x * width,
            0,
            side * (depth / 2 - 0.08),
          ),
          PALETTE.barkBrown,
        ),
      ),
      ...middles(width, plankCount(width)).map((x, index, { length }) => {
        // The planks broke off at different lengths.
        const long = end * [1, 0.75, 1.1, 0.85][index % 4];
        return part(
          box((width / length) * 0.88, 0.16, long).translate(
            x,
            0,
            side * (depth / 2 - long / 2),
          ),
          index % 2 === 0 ? PALETTE.woodBrown : PALETTE.lightTan,
        );
      }),
    ]),
  ];
}

/** A plank with a nail at each end, lying around the origin. */
function plank(): Part[] {
  return [
    part(box(0.86, 0.08, 0.26), PALETTE.lightTan),
    part(box(0.88, 0.04, 0.28).translate(0, -0.03, 0), PALETTE.barkBrown),
    ...[-0.34, 0.34].map((x) =>
      part(lying(0.035, 6).translate(x, 0.085, 0), PALETTE.cocoa),
    ),
  ];
}

/** Five petals around a heart, lying around the origin before place moves it. */
function flower(
  radius: number,
  petals: PaletteColor,
  heart: PaletteColor,
  place: (geometry: BufferGeometry) => BufferGeometry,
): Part[] {
  return [
    ...[0, 1, 2, 3, 4].map((petal) =>
      part(
        place(
          lying(radius * 0.42, 8)
            .translate(0, 0.01, -radius * 0.58)
            .rotateY((petal * 2 * Math.PI) / 5),
        ),
        petals,
      ),
    ),
    part(place(lying(radius * 0.34, 8).translate(0, 0.02, 0)), heart),
  ];
}

/** The upper half of a ball, stretched to this height and open below. */
function cap(radius: number, height: number, sides: number): BufferGeometry {
  return new SphereGeometry(1, sides, 3, 0, 2 * Math.PI, 0, Math.PI / 2).scale(
    radius,
    height,
    radius,
  );
}

/** A round slab that starts at the ground. */
function disc(radius: number, height: number): BufferGeometry {
  return new CylinderGeometry(radius, radius, height, 14).translate(
    0,
    height / 2,
    0,
  );
}

/** A circle that faces up, around the origin. */
function lying(radius: number, sides: number): BufferGeometry {
  return new CircleGeometry(radius, sides).rotateX(-Math.PI / 2);
}

/** Four planks for each tile, up to the most. */
function plankCount(width: number): number {
  return Math.min(MAX_PLANKS, Math.round(width * 4));
}

/** The middles of this many equal strips that a length around 0 is cut into. */
function middles(length: number, count: number): number[] {
  return Array.from(
    { length: count },
    (_, strip) => length * ((strip + 0.5) / count - 0.5),
  );
}
