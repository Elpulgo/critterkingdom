import { describe, expect, it } from "vitest";
import { Vec } from "../geom/geom";
import { knockback } from "./knockback";

describe("a knockback", () => {
  it.each([
    {
      name: "pushes left from an attacker on the right",
      attacker: new Vec(1.25, 0.625),
      target: new Vec(0.75, 0.625),
      want: new Vec(-0.75, 0),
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
