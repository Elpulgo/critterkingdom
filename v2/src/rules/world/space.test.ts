import { describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { toWorld } from "./space";

describe("toWorld", () => {
  it("turns down the map into depth, on the ground plane when no height is given", () => {
    expect(toWorld(new Vec(3, 5))).toEqual({ x: 3, y: 0, z: 5 });
  });

  it("turns the height into up", () => {
    expect(toWorld(new Vec(3, 5), 2)).toEqual({ x: 3, y: 2, z: 5 });
  });
});
