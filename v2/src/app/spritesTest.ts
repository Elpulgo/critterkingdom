import { MathUtils, OrthographicCamera, type Texture } from "three";
import { createBrowserLoader } from "../assets/browserLoader";
import type { AssetLoader } from "../assets/loader";
import {
  CAMERA_DISTANCE,
  CAMERA_FOV_DEGREES,
  CAMERA_PITCH_DEGREES,
} from "../render/followCamera";
import { createRenderer } from "../render/renderer";
import {
  type CharacterSprite,
  type CharacterState,
  createCharacterSprite,
} from "../render/sprites/characterSprite";
import { createMapScene } from "../render/world/mapScene";
import { Vec } from "../rules/geom/geom";
import { TICKS_PER_SECOND } from "../rules/tick";
import { toWorld } from "../rules/world/space";
import {
  type GameMap,
  parseMap,
  TILED_TILE_SIZE,
} from "../rules/world/tilemap";
import { type CharacterSource, loadCharacterArt } from "./characterArt";
import { createGameLoop } from "./gameLoop";
import { readSettings } from "./settings";

const TICK_SECONDS = 1 / TICKS_PER_SECOND;

/** Every rig in assets/data/rigs. */
const RIGS = [
  "bunny",
  "doll_dancer",
  "doll_explorer",
  "doll_star",
  "emberpup",
  "fox",
  "hedgehog",
  "horse",
  "leafling",
  "pony",
  "puddlefin",
  "zapbug",
];

/** A villager and an enemy, which have no rig. */
const UNRIGGED = ["npcs/mayor_owl", "enemies/sulky_slime"];

/** From one character to the next, in world units. */
const SPACING = 1.85;

/** The ground is just large enough to fill the picture, in cells. */
const COLS = 28;
const ROWS = 12;
/** The middle of the row, and of the picture. */
const MIDDLE = new Vec(COLS / 2, ROWS / 2);

/** What everybody plays, one after the other, before turning to a new side. */
const ANIMATIONS = [
  // Long enough for the blink, which ends each 4 seconds of a rig's idle.
  { name: "idle", seconds: 4 },
  { name: "walk", seconds: 2 },
  { name: "swing", seconds: 2 },
  { name: "hurt", seconds: 2 },
  { name: "nap", seconds: 2 },
] as const;

const SECONDS_PER_FACING = ANIMATIONS.reduce(
  (sum, { seconds }) => sum + seconds,
  0,
);

const FACINGS = ["down", "right", "up", "left"] as const;

/** An action starts again this often, because a swing is over in a moment. */
const ACTION_SECONDS = 1;

const canvas = document.querySelector("canvas")!;
const result = document.querySelector("pre")!;

try {
  const loader = await createBrowserLoader();
  showRow(await loadRow(loader, new URLSearchParams(window.location.search)));
} catch (error) {
  // An AssetError says itself which asset failed, where and why.
  result.textContent = String(error);
  throw error;
}

/**
 * Loads everybody in the row. In the page's URL, `?coat=grey` gives the rigs
 * another coat, `?hat=leaf_crown` puts a hat on everybody with a head, and
 * `?emote=heart` shows an emote above everybody.
 */
async function loadRow(
  loader: AssetLoader<Texture, unknown>,
  params: URLSearchParams,
): Promise<CharacterSprite[]> {
  const [hat, emote] = await Promise.all(
    ["hat", "emote"].map((kind) => {
      const id = params.get(kind);
      return id ? loader.loadImage(`sprites/${kind}s/${id}.png`) : undefined;
    }),
  );
  const coatId = params.get("coat");

  async function load(source: CharacterSource) {
    // Only the playable species, which are the ones with a rig, have coats.
    const coat =
      "rig" in source && coatId ? { species: source.rig, coatId } : undefined;
    const art = await loadCharacterArt(loader, source, coat);
    const sprite = createCharacterSprite(art.character, art.texture, art.atlas);
    sprite.setHat(hat);
    sprite.setEmote(emote);
    return sprite;
  }
  return Promise.all([
    ...RIGS.map((rig) => load({ rig })),
    ...UNRIGGED.map((sprite) => load({ sprite })),
  ]);
}

/** Puts the row on the page and plays every animation on every side. */
function showRow(sprites: readonly CharacterSprite[]) {
  const map = flatMeadow();
  const { scene } = createMapScene(map);
  sprites.forEach(({ object }) => scene.add(object));

  const { clientWidth, clientHeight } = canvas;
  const { maxPixelRatio } = readSettings(window.location.search);
  const renderer = createRenderer(canvas, { maxPixelRatio });
  renderer.resize(clientWidth, clientHeight, window.devicePixelRatio);
  const camera = createRowCamera(clientWidth / clientHeight);

  const names = [...RIGS, ...UNRIGGED].join(", ");
  let ticks = 0;
  let drawnTicks = 0;
  createGameLoop({
    stepSeconds: TICK_SECONDS,
    maxFrameSeconds: 0.1,
    update() {
      ticks++;
    },
    render() {
      const { animation, state } = momentAt(ticks / TICKS_PER_SECOND);
      const dtSeconds = (ticks - drawnTicks) / TICKS_PER_SECOND;
      drawnTicks = ticks;
      sprites.forEach((sprite, i) => {
        const x = (i - (sprites.length - 1) / 2) * SPACING;
        const position = toWorld(MIDDLE.add(new Vec(x, 0)));
        sprite.update(
          { ...state, position, face: "default", lift: 0, dtSeconds },
          camera,
        );
      });
      renderer.render(scene, camera);
      result.textContent =
        `From left to right: ${names}\n` +
        `Now: ${animation}, facing ${state.facing}`;
    },
    requestFrame: requestAnimationFrame,
    cancelFrame: cancelAnimationFrame,
  }).start();
}

/**
 * A camera that looks at the row from the game's angle and distance and shows
 * it as large. Without perspective, which would slant the characters at the
 * ends of so wide a row, each one looks as in the middle of the game's picture.
 */
function createRowCamera(aspect: number): OrthographicCamera {
  const halfFov = MathUtils.degToRad(CAMERA_FOV_DEGREES / 2);
  const top = CAMERA_DISTANCE * Math.tan(halfFov);
  const right = top * aspect;
  const camera = new OrthographicCamera(-right, right, top, -top, 0.5, 100);
  const pitch = MathUtils.degToRad(CAMERA_PITCH_DEGREES);
  const { x, y, z } = toWorld(MIDDLE, CAMERA_DISTANCE * Math.sin(pitch));
  camera.position.set(x, y, z + CAMERA_DISTANCE * Math.cos(pitch));
  camera.rotation.x = -pitch;
  return camera;
}

/** What everybody does this many seconds after the start. */
function momentAt(seconds: number): {
  animation: string;
  state: Pick<CharacterState, "facing" | "walking" | "action">;
} {
  const turns = Math.floor(seconds / SECONDS_PER_FACING);
  const facing = FACINGS[turns % FACINGS.length];
  let into = seconds % SECONDS_PER_FACING;
  let index = 0;
  while (into >= ANIMATIONS[index].seconds) {
    into -= ANIMATIONS[index].seconds;
    index++;
  }
  const { name } = ANIMATIONS[index];
  const action =
    name === "idle" || name === "walk"
      ? undefined
      : { name, seconds: into % ACTION_SECONDS };
  return {
    animation: name,
    state: { facing, walking: name === "walk", action },
  };
}

/** Flat grass with nothing on it, in the light of the village. */
function flatMeadow(): GameMap {
  const size = { width: COLS, height: ROWS };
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
        data: Array<number>(COLS * ROWS).fill(1),
      },
    ],
  });
}
