import {
  BoxGeometry,
  type BufferGeometry,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Scene,
  ShaderMaterial,
  Texture,
} from "three";
import { expect, it } from "vitest";
import { disposeObject3D } from "./dispose";

/** Counts the events that make three.js free the resource on the GPU. */
function countDisposals(resource: BufferGeometry | Material | Texture) {
  const count = { disposals: 0 };
  resource.addEventListener("dispose", () => count.disposals++);
  return count;
}

it("frees every geometry, material and texture of a scene once when it is left", () => {
  const sharedGeometry = new BoxGeometry();
  const sharedTexture = new Texture();
  const sharedMaterial = new MeshBasicMaterial({ map: sharedTexture });

  const sidesGeometry = new BoxGeometry();
  const bumps = new Texture();
  const glow = new Texture();
  const side = new MeshStandardMaterial({
    map: sharedTexture,
    normalMap: bumps,
  });
  const shaderSide = new ShaderMaterial({
    uniforms: { glow: { value: glow } },
  });

  const scene = new Scene();
  const nested = new Group();
  nested.add(new Mesh(sharedGeometry, sharedMaterial));
  nested.add(new Mesh(sidesGeometry, [side, shaderSide]));
  scene.add(new Mesh(sharedGeometry, sharedMaterial), nested);

  const counts = {
    sharedGeometry: countDisposals(sharedGeometry),
    sharedTexture: countDisposals(sharedTexture),
    sharedMaterial: countDisposals(sharedMaterial),
    sidesGeometry: countDisposals(sidesGeometry),
    bumps: countDisposals(bumps),
    glow: countDisposals(glow),
    side: countDisposals(side),
    shaderSide: countDisposals(shaderSide),
  };

  disposeObject3D(scene);

  expect(counts).toEqual({
    sharedGeometry: { disposals: 1 },
    sharedTexture: { disposals: 1 },
    sharedMaterial: { disposals: 1 },
    sidesGeometry: { disposals: 1 },
    bumps: { disposals: 1 },
    glow: { disposals: 1 },
    side: { disposals: 1 },
    shaderSide: { disposals: 1 },
  });
});

it("keeps the texture of a mesh beside the map that is left", () => {
  const map = new Group();
  map.add(
    new Mesh(new BoxGeometry(), new MeshBasicMaterial({ map: new Texture() })),
  );
  const playerTexture = new Texture();
  const player = new Mesh(
    new BoxGeometry(),
    new MeshBasicMaterial({ map: playerTexture }),
  );
  const scene = new Scene();
  scene.add(map, player);
  const playerCount = countDisposals(playerTexture);

  disposeObject3D(map);

  expect(playerCount).toEqual({ disposals: 0 });
});
