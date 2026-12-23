import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { toWorld } from "../../rules/world/space";
import { parseMap } from "../../rules/world/tilemap";
import { titleCameraPosition } from "./titleCamera";

it("drifts over the village for a whole minute and ends where it began", () => {
  const file = new URL("../../../../assets/maps/village.tmj", import.meta.url);
  const village = parseMap(JSON.parse(readFileSync(file, "utf8")));
  const spot = toWorld(village.defaultSpawn()!);
  const path = Array.from({ length: 61 }, (_, second) =>
    titleCameraPosition(spot, second),
  );

  // The village is 40 cells wide and 30 deep.
  for (const { x, z } of path) {
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(40);
    expect(z).toBeGreaterThan(0);
    expect(z).toBeLessThan(30);
  }
  const [start, end] = [path[0], path[60]];
  expect(end.x).toBeCloseTo(start.x, 10);
  expect(end.y).toBeCloseTo(start.y, 10);
  expect(end.z).toBeCloseTo(start.z, 10);
  // Half a minute in, it is on the other side of its path.
  expect(path[30].z).toBeLessThan(start.z - 1);
});
