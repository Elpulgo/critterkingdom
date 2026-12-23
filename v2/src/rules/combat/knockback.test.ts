import { describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { knockback } from "./knockback";

describe("a knockback", () => {
  it.each([
    {
      name: "pushes right from an attacker on the left",
      attacker: new Vec(0, 0),
      target: new Vec(0.3125, 0),
      want: new Vec(0.75, 0),
    },
    {
      name: "pushes left from an attacker on the right",
      attacker: new Vec(1.25, 0.625),
      target: new Vec(0.75, 0.625),
      want: new Vec(-0.75, 0),
    },
    {
      name: "pushes down from an attacker above",
      attacker: new Vec(0.625, 0.25),
      target: new Vec(0.625, 0.5625),
      want: new Vec(0, 0.75),
    },
    {
      name: "pushes up from an attacker below",
      attacker: new Vec(0.625, 1.875),
      target: new Vec(0.625, 0.9375),
      want: new Vec(0, -0.75),
    },
    {
      name: "pushes along the diagonal from an attacker on a 3-4-5 diagonal",
      attacker: new Vec(0, 0),
      target: new Vec(0.1875, 0.25),
      want: new Vec(0.45, 0.6),
    },
    {
      name: "does not push at all from the same spot",
      attacker: new Vec(0.875, 1.375),
      target: new Vec(0.875, 1.375),
      want: new Vec(0, 0),
    },
  ])("$name", ({ attacker, target, want }) => {
    const push = knockback(attacker, target);

    expect(push.x).toBeCloseTo(want.x, 9);
    expect(push.y).toBeCloseTo(want.y, 9);
  });
});
