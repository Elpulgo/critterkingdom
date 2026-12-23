import { Color } from "three";
import { expect, it } from "vitest";
import { PALETTE } from "../palette";
import { HAT_TRIANGLE_BUDGET } from "./budgets";
import { createHat } from "./hats";

it.each(["glow_hat", "grandmas_hat", "leaf_crown"])(
  "makes the %s in palette colours and within the triangle budget",
  (id) => {
    const { geometry } = createHat(id);
    const { color, position } = geometry.attributes;
    const palette = new Set<number>(Object.values(PALETTE));
    const colors = Array.from({ length: color.count }, (_, vertex) =>
      new Color().fromBufferAttribute(color, vertex).getHex(),
    );

    expect(colors.filter((hex) => !palette.has(hex))).toEqual([]);
    const triangles = (geometry.index ?? position).count / 3;
    expect(triangles).toBeGreaterThan(0);
    expect(triangles).toBeLessThanOrEqual(HAT_TRIANGLE_BUDGET);
  },
);
