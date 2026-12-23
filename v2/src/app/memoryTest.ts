import { HemisphereLight, OrthographicCamera, Scene } from "three";
import { createBrowserLoader } from "../assets/browserLoader";
import { createCharacterModel } from "../render/models/characterModel";
import { describeCharacter } from "../render/models/roster";
import { createRenderer, type Renderer } from "../render/renderer";
import { mapNeeds } from "../rules/mapNeeds";
import { readSettings } from "./settings";

const ROUNDS = 10;

/** The room for each villager in the picture, in world units. */
const VILLAGER_ROOM = { width: 2, height: 3 };

/** How many of each three.js has on the GPU. */
interface MemoryCounts {
  geometries: number;
  textures: number;
}

/** The counts while the villagers are on screen, and after leaving them. */
interface Round {
  drawn: MemoryCounts;
  left: MemoryCounts;
}

const canvas = document.querySelector("canvas")!;
const result = document.querySelector("pre")!;

try {
  const villagers = await loadVillagers();
  const { maxPixelRatio } = readSettings(window.location.search);
  const renderer = createRenderer(canvas, { maxPixelRatio });
  renderer.resize(
    canvas.clientWidth,
    canvas.clientHeight,
    window.devicePixelRatio,
  );

  const rounds = Array.from({ length: ROUNDS }, () =>
    drawAndLeave(renderer, villagers),
  );
  result.textContent = [
    ...rounds.map(describe),
    memoryWentBackDown(rounds) ? "PASS" : "FAIL",
  ].join("\n");
} catch (error) {
  // An AssetError says itself which asset failed, where and why.
  result.textContent = String(error);
  throw error;
}

/** The ids of the village's villagers. */
async function loadVillagers(): Promise<string[]> {
  const loader = await createBrowserLoader();
  const { map } = await loader.loadMap("village");
  return mapNeeds(map).npcs;
}

/**
 * Makes the models of the villagers, as entering their map does, draws them
 * once and leaves them again.
 */
function drawAndLeave(renderer: Renderer, villagers: string[]): Round {
  const models = villagers.map((id) =>
    createCharacterModel(describeCharacter("villager", id)),
  );
  // They stand side by side, all in view: three.js uploads nothing for a mesh
  // that the camera cannot see.
  const { width, height } = VILLAGER_ROOM;
  models.forEach(({ object }, i) => {
    object.position.x = (i + 0.5) * width;
  });
  const camera = new OrthographicCamera(
    0,
    models.length * width,
    height,
    0,
    0,
    20,
  );
  camera.position.z = 10;

  const scene = new Scene();
  scene.add(new HemisphereLight(), ...models.map(({ object }) => object));
  renderer.render(scene, camera);
  const drawn = readMemory(renderer);

  models.forEach((model) => model.dispose());
  return { drawn, left: readMemory(renderer) };
}

/** Copies the counts, because three.js keeps changing its own object. */
function readMemory(renderer: Renderer): MemoryCounts {
  const { geometries, textures } = renderer.info.memory;
  return { geometries, textures };
}

/**
 * True when the last round left as much on the GPU as the first one did, and
 * leaving has freed textures: a model keeps the places of its bones in one.
 */
function memoryWentBackDown(rounds: Round[]): boolean {
  const first = rounds[0].left;
  const last = rounds[rounds.length - 1];
  return (
    last.left.geometries === first.geometries &&
    last.left.textures === first.textures &&
    last.left.textures < last.drawn.textures
  );
}

function describe({ drawn, left }: Round, index: number): string {
  return (
    `Round ${index + 1}: ` +
    `${left.geometries} geometries and ${left.textures} textures left, of ` +
    `${drawn.geometries} and ${drawn.textures} drawn`
  );
}
