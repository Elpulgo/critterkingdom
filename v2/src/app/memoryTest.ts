import {
  Group,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  type Texture,
} from "three";
import { createBrowserLoader } from "../assets/browserLoader";
import { disposeObject3D } from "../render/dispose";
import { createRenderer, type Renderer } from "../render/renderer";
import { mapNeeds } from "../rules/mapNeeds";
import { readSettings } from "./settings";

const ROUNDS = 10;

/** How many of each three.js has on the GPU. */
interface MemoryCounts {
  geometries: number;
  textures: number;
}

/** The counts while the stand-in map is on screen, and after leaving it. */
interface Round {
  drawn: MemoryCounts;
  left: MemoryCounts;
}

const canvas = document.querySelector("canvas")!;
const result = document.querySelector("pre")!;

try {
  const textures = await loadTextures();
  const { maxPixelRatio } = readSettings(window.location.search);
  const renderer = createRenderer(canvas, { maxPixelRatio });
  renderer.resize(
    canvas.clientWidth,
    canvas.clientHeight,
    window.devicePixelRatio,
  );

  const rounds = Array.from({ length: ROUNDS }, () =>
    drawAndLeave(renderer, textures),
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

/** The images of the village's villagers and of the frog. */
async function loadTextures(): Promise<Texture[]> {
  const loader = await createBrowserLoader();
  const { map } = await loader.loadMap("village");
  const sheets = await Promise.all(
    [...mapNeeds(map).assets.npcSheets, "critters/frog"].map((character) =>
      loader.loadPartSheet(character),
    ),
  );
  return sheets.flatMap((sheet) => Object.values(sheet.textures));
}

/** Enters a stand-in for a map, draws it once and leaves it again. */
function drawAndLeave(renderer: Renderer, textures: Texture[]): Round {
  // The planes fill a square grid, all in view: three.js uploads nothing for a
  // mesh that the camera cannot see.
  const columns = Math.ceil(Math.sqrt(textures.length));
  const camera = new OrthographicCamera(0, columns, columns, 0, 0, 2);
  camera.position.z = 1;

  const map = new Group();
  textures.forEach((texture, i) => {
    const plane = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({ map: texture, transparent: true }),
    );
    plane.position.set((i % columns) + 0.5, Math.floor(i / columns) + 0.5, 0);
    map.add(plane);
  });

  const scene = new Scene();
  scene.add(map);
  renderer.render(scene, camera);
  const drawn = readMemory(renderer);

  scene.remove(map);
  disposeObject3D(map);
  return { drawn, left: readMemory(renderer) };
}

/** Copies the counts, because three.js keeps changing its own object. */
function readMemory(renderer: Renderer): MemoryCounts {
  const { geometries, textures } = renderer.info.memory;
  return { geometries, textures };
}

/**
 * True when the last round left as much on the GPU as the first one did. The
 * loader's textures are the same ones in every round, so their number would not
 * grow if they were never freed: they must also go down on leaving.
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
