import { readFileSync } from "node:fs";
import { SkinnedMesh } from "three";
import { expect, it } from "vitest";
import { parseMap } from "../../rules/world/tilemap";
import { createTitleScene, type TitleScene } from "./titleScene";

function readAsset(path: string): unknown {
  const file = new URL(`../../../../assets/${path}`, import.meta.url);
  return JSON.parse(readFileSync(file, "utf8"));
}

/** The critters in the picture; nothing else in it has bones. */
function crittersIn({ scene }: TitleScene): SkinnedMesh[] {
  return scene.children
    .flatMap(({ children }) => children)
    .filter((object) => object instanceof SkinnedMesh);
}

it("frees the critter shown before when another takes its place, and the last one when the title closes", () => {
  const rigs = new Map(
    ["fox", "bunny"].map((id) => [id, readAsset(`data/rigs/${id}.json`)]),
  );
  const title = createTitleScene(parseMap(readAsset("maps/village.tmj")), rigs);
  const freed: string[] = [];
  /** Shows a critter and notes when three.js is told to free its geometry. */
  function show(species: string, coatId: string) {
    title.setPreview(species, coatId);
    const critters = crittersIn(title);
    expect(critters.map(({ name }) => name)).toEqual([species]);
    critters[0].geometry.addEventListener("dispose", () =>
      freed.push(`${species} in ${coatId}`),
    );
  }

  show("fox", "orange");
  show("bunny", "cream");
  expect(freed).toEqual(["fox in orange"]);
  show("bunny", "grey");
  expect(freed).toEqual(["fox in orange", "bunny in cream"]);

  title.dispose();
  expect(freed).toEqual(["fox in orange", "bunny in cream", "bunny in grey"]);
});
