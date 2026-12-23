import { MathUtils, OrthographicCamera, type Texture } from "three";
import { createBrowserLoader } from "../assets/browserLoader";
import type { AssetLoader } from "../assets/loader";
import { CAMERA_DISTANCE, CAMERA_PITCH_DEGREES } from "../render/followCamera";
import {
  type CharacterModel,
  createCharacterModel,
} from "../render/models/characterModel";
import { type CharacterKind, ROSTER } from "../render/models/roster";
import { createRenderer } from "../render/renderer";
import { createMapScene } from "../render/world/mapScene";
import { Vec } from "../rules/geom/geom";
import { TICKS_PER_SECOND } from "../rules/tick";
import { toWorld } from "../rules/world/space";
import {
  type GameMap,
  parseMap,
  TILED_TILE_SIZE,
} from "../rules/world/tilemap";
import {
  type CharactersTestSettings,
  momentAt,
  readCharactersTestSettings,
} from "./charactersTestSettings";
import { createGameLoop } from "./gameLoop";
import { readSettings } from "./settings";

const TICK_SECONDS = 1 / TICKS_PER_SECOND;

const PITCH = MathUtils.degToRad(CAMERA_PITCH_DEGREES);

/** How large a world unit is on the page, about as in the game on a tablet. */
const CSS_PIXELS_PER_UNIT = 68;

/** The room that a row needs, in world units on the ground. */
interface RowRoom {
  /** From one character to the next. */
  readonly spacing: number;
  /**
   * Behind the feet. The camera sees a tall character cover the ground behind
   * it, with its hat and its emote too.
   */
  readonly behind: number;
  readonly before: number;
}

const ROOM: RowRoom = { spacing: 1.85, behind: 3, before: 0.8 };
const BOSS_ROOM: RowRoom = { spacing: 3.6, behind: 4.2, before: 2.2 };

/** The characters of one kind, side by side. */
interface Row {
  readonly kind: CharacterKind;
  readonly room: RowRoom;
  readonly ids: readonly string[];
  readonly models: readonly CharacterModel[];
}

const canvas = document.querySelector("canvas")!;
const names = document.querySelector("#names")!;
const now = document.querySelector("#now")!;

try {
  const settings = readCharactersTestSettings(window.location.search);
  showRows(await loadRows(await createBrowserLoader(), settings));
} catch (error) {
  // An AssetError says itself which asset failed, where and why.
  now.textContent = String(error);
  throw error;
}

async function loadRows(
  loader: AssetLoader<Texture, unknown>,
  { kinds, coatId, hat, emote }: CharactersTestSettings,
): Promise<Row[]> {
  const emoteTexture =
    emote === undefined
      ? undefined
      : await loader.loadImage(`sprites/emotes/${emote}.png`);

  async function load(kind: CharacterKind): Promise<Row> {
    const models = await Promise.all(
      ROSTER[kind].map(async (description) => {
        const { id } = description;
        // Only the playable critters have a rig, and coats.
        const options =
          kind === "playable"
            ? {
                rig: await loader.loadJson(`data/rigs/${id}.json`),
                coat: coatId ? { species: id, coatId } : undefined,
              }
            : {};
        const model = createCharacterModel(description, options);
        model.setHat(hat);
        model.setEmote(emoteTexture);
        return model;
      }),
    );
    return {
      kind,
      room: kind === "boss" ? BOSS_ROOM : ROOM,
      ids: ROSTER[kind].map(({ id }) => id),
      models,
    };
  }
  return Promise.all(kinds.map(load));
}

/** Puts the rows on the page and plays every animation on every side. */
function showRows(rows: readonly Row[]) {
  const map = flatMeadow(
    Math.max(...rows.map(({ room, ids }) => room.spacing * ids.length)),
    rows.reduce((sum, { room }) => sum + room.behind + room.before, 0),
  );
  const { scene } = createMapScene(map);
  // It would make the rows at the back paler than they are in the game.
  scene.fog = null;
  const placed = placeRows(rows, map.cols / 2);
  placed.forEach(({ model }) => scene.add(model.object));

  // The picture shows the whole meadow and nothing beside it. The camera looks
  // down at a slant, which makes the meadow less high in the picture.
  const width = map.cols;
  const height = map.rows * Math.sin(PITCH);
  canvas.style.width = `${width * CSS_PIXELS_PER_UNIT}px`;
  canvas.style.height = `${height * CSS_PIXELS_PER_UNIT}px`;
  const { maxPixelRatio } = readSettings(window.location.search);
  const renderer = createRenderer(canvas, { maxPixelRatio });
  renderer.resize(
    canvas.clientWidth,
    canvas.clientHeight,
    window.devicePixelRatio,
  );
  const camera = createMeadowCamera(map, width, height);

  names.textContent = [
    "From left to right, and from the back to the front:",
    ...rows.map(({ kind, ids }) => `${kind}: ${ids.join(", ")}`),
  ].join("\n");
  let ticks = 0;
  let drawnTicks = 0;
  createGameLoop({
    stepSeconds: TICK_SECONDS,
    maxFrameSeconds: 0.1,
    update() {
      ticks++;
    },
    render() {
      const { animation, ...state } = momentAt(ticks / TICKS_PER_SECOND);
      const dtSeconds = (ticks - drawnTicks) / TICKS_PER_SECOND;
      drawnTicks = ticks;
      for (const { model, position } of placed) {
        model.update({ ...state, position, lift: 0, dtSeconds });
      }
      renderer.render(scene, camera);
      now.textContent = `Now: ${animation}, ${state.face} face, facing ${state.facing}`;
    },
    requestFrame: requestAnimationFrame,
    cancelFrame: cancelAnimationFrame,
  }).start();
}

/** Where each character stands: the first row at the back, each in the middle. */
function placeRows(rows: readonly Row[], middle: number) {
  let back = 0;
  return rows.flatMap(({ room, models }) => {
    const y = back + room.behind;
    back = y + room.before;
    return models.map((model, i) => {
      const x = middle + (i - (models.length - 1) / 2) * room.spacing;
      return { model, position: toWorld(new Vec(x, y)) };
    });
  });
}

/**
 * A camera that looks at the middle of the meadow from the game's angle.
 * Without perspective, which would slant the characters at the ends of so wide
 * a row, each one looks as in the middle of the game's picture.
 */
function createMeadowCamera(
  { cols, rows }: GameMap,
  width: number,
  height: number,
): OrthographicCamera {
  const [right, top] = [width / 2, height / 2];
  // Far enough away to have the front row before it, too.
  const distance = CAMERA_DISTANCE + rows;
  const camera = new OrthographicCamera(-right, right, top, -top, 0.5, 100);
  const middle = new Vec(cols / 2, rows / 2);
  const { x, y, z } = toWorld(middle, distance * Math.sin(PITCH));
  camera.position.set(x, y, z + distance * Math.cos(PITCH));
  camera.rotation.x = -PITCH;
  return camera;
}

/** Flat grass of at least this size, with nothing on it, in the village's light. */
function flatMeadow(width: number, depth: number): GameMap {
  const size = { width: Math.ceil(width), height: Math.ceil(depth) };
  return parseMap({
    orientation: "orthogonal",
    ...size,
    tilewidth: TILED_TILE_SIZE,
    tileheight: TILED_TILE_SIZE,
    properties: [{ name: "biome", value: "village" }],
    tilesets: [{ firstgid: 1, name: "grass", tilecount: 1 }],
    layers: [
      {
        name: "ground",
        type: "tilelayer",
        ...size,
        data: Array<number>(size.width * size.height).fill(1),
      },
    ],
  });
}
