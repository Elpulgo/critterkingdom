import { Vector3 } from "three";
import { expect, it } from "vitest";
import { createFollowCamera } from "../render/followCamera";
import { createCharacterModel } from "../render/models/characterModel";
import { describeCharacter } from "../render/models/roster";
import { screenPoint } from "../render/screenPoint";
import { Vec } from "../rules/geom/geom";
import type { TapTarget } from "../rules/input/commands";
import { toWorld } from "../rules/world/space";
import { pickAt } from "./pick";

it("picks the tallest villager with a tap on the very top of it", () => {
  const baker: TapTarget = {
    id: "baker_badger",
    kind: "villager",
    pos: new Vec(20, 15),
  };
  const canvas = { width: 1024, height: 768 };
  const { camera, ...follow } = createFollowCamera({ cols: 40, rows: 30 });
  follow.resize(canvas.width, canvas.height);
  follow.setTarget(toWorld(baker.pos));
  follow.snap();
  follow.apply(0);
  const { object, mesh, update } = createCharacterModel(
    describeCharacter("villager", baker.id),
  );
  update({
    position: toWorld(baker.pos),
    facing: "down",
    walking: false,
    face: "default",
    lift: 0,
    dtSeconds: 0,
  });
  object.updateMatrixWorld(true);

  const { count } = mesh.geometry.attributes.position;
  const top = Array.from({ length: count }, (_, vertex) => {
    const point = mesh.getVertexPosition(vertex, new Vector3());
    const { width, height } = canvas;
    return screenPoint(camera, mesh.localToWorld(point), width, height)!;
  }).reduce((highest, shown) => (shown.y < highest.y ? shown : highest));

  expect(pickAt(camera, top.x, top.y, canvas, [baker])?.target).toBe(baker);
});

it("picks a villager with a tap on it, also where an enemy stands in front of it", () => {
  const baker: TapTarget = {
    id: "baker_badger",
    kind: "villager",
    pos: new Vec(20, 15),
  };
  const slime: TapTarget = {
    id: "sulky_slime",
    kind: "enemy",
    pos: new Vec(20, 15.25),
  };
  const canvas = { width: 1024, height: 768 };
  const { camera, ...follow } = createFollowCamera({ cols: 40, rows: 30 });
  follow.resize(canvas.width, canvas.height);
  follow.setTarget(toWorld(baker.pos));
  follow.snap();
  follow.apply(0);
  const body = { ...toWorld(baker.pos), y: 0.75 };
  const { x, y } = screenPoint(camera, body, canvas.width, canvas.height)!;

  expect(pickAt(camera, x, y, canvas, [slime])?.target).toBe(slime);
  expect(pickAt(camera, x, y, canvas, [baker, slime])?.target).toBe(baker);
});
