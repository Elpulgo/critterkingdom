import {
  type BufferGeometry,
  Color,
  Mesh,
  type MeshLambertMaterial,
  type Object3D,
  Texture,
  Vector3,
} from "three";
import { expect, it } from "vitest";
import { Effects } from "../../rules/combat/effects";
import { BOSS_KINDS, spawnBoss } from "../../rules/entity/boss";
import { Rect, Vec } from "../../rules/geom/geom";
import { centreOf } from "../../rules/world/markerObject";
import { createEffectLayer, type EffectFrame } from "./effects";

/** Stands in for the asset loader: a texture with the path as its name. */
async function loadImage(path: string): Promise<Texture> {
  const texture = new Texture();
  texture.name = path;
  return texture;
}

const NOTHING: EffectFrame = {
  particles: [],
  clouds: [],
  spores: [],
  bossHazards: [],
  shots: [],
};

const SWOOSH = "sprites/effects/swoosh_arc.png";
const SPARK = "sprites/effects/hit_spark.png";
const CLOUD = "sprites/effects/poof_cloud.png";
const FLOWER = "sprites/effects/flower_burst.png";
const HEART = "sprites/emotes/heart.png";
const SPORE = "sprites/effects/spore_cloud.png";

type PictureMesh = Mesh<BufferGeometry, MeshLambertMaterial>;

/** The meshes that show, by their image. */
function shownIn(object: Object3D): Map<string, PictureMesh> {
  const shown = new Map<string, PictureMesh>();
  object.updateMatrixWorld();
  object.traverseVisible((child) => {
    if (child instanceof Mesh) {
      const mesh = child as PictureMesh;
      shown.set(mesh.material.map!.name, mesh);
    }
  });
  return shown;
}

/** How many pictures of each image show. */
function counts(object: Object3D): Record<string, number> {
  return Object.fromEntries(
    [...shownIn(object)].map(([image, { geometry }]) => [
      image,
      geometry.drawRange.count / 6,
    ]),
  );
}

/** The tint of each shown picture of the image. */
function tints(object: Object3D, image: string): string[] {
  const { geometry } = shownIn(object).get(image)!;
  const { color } = geometry.attributes;
  return Array.from({ length: geometry.drawRange.count / 6 }, (_, i) =>
    new Color().fromBufferAttribute(color, i * 4).getHexString(),
  );
}

/** The middle, the width and the opacity of each shown picture of the image. */
function pictures(object: Object3D, image: string) {
  const { geometry } = shownIn(object).get(image)!;
  const { position, color } = geometry.attributes;
  return Array.from({ length: geometry.drawRange.count / 6 }, (_, i) => {
    // The first corner is the top left one, and the last the bottom right one.
    const from = new Vector3().fromBufferAttribute(position, i * 4);
    const to = new Vector3().fromBufferAttribute(position, i * 4 + 3);
    return {
      middle: from.clone().add(to).divideScalar(2).toArray(),
      width: to.x - from.x,
      alpha: color.getW(i * 4),
    };
  });
}

it.each([
  { way: "right", dir: new Vec(1, 0), middle: [4.5, 0.5, 6] },
  { way: "down", dir: new Vec(0, 1), middle: [4, 0.5, 6.5] },
  { way: "left", dir: new Vec(-1, 0), middle: [3.5, 0.5, 6] },
  { way: "up", dir: new Vec(0, -1), middle: [4, 0.5, 5.5] },
  { way: "aslant", dir: new Vec(0.6, -0.8), middle: [4.3, 0.5, 5.6] },
])(
  "a swing to the $way shows an arc that opens that way, only while it lasts",
  async ({ dir, middle }) => {
    const { object, update } = await createEffectLayer(loadImage);
    expect(counts(object)).toEqual({});

    // The feet are at (4, 6), and the middle of the body is half a unit up.
    const swing = { origin: new Vec(4, 5.5), dir, progress: 0.5 };
    update({ ...NOTHING, swing });

    expect(counts(object)).toEqual({ [SWOOSH]: 1 });
    const arc = shownIn(object).get(SWOOSH)!;
    arc.position.toArray().forEach((at, axis) => {
      expect(at).toBeCloseTo(middle[axis], 9);
    });
    // The arc is drawn for a swing to the right.
    const drawnRight = new Vector3(1, 0, 0).applyQuaternion(arc.quaternion);
    expect(drawnRight.x).toBeCloseTo(dir.x, 9);
    expect(drawnRight.y).toBeCloseTo(0, 9);
    expect(drawnRight.z).toBeCloseTo(dir.y, 9);

    update(NOTHING);
    expect(counts(object)).toEqual({});
  },
);

it("shows one picture for each particle, cloud, spore and sparkle in flight, and none once they are gone", async () => {
  const { object, update } = await createEffectLayer(loadImage);
  const effects = new Effects();
  effects.add("pop", new Vec(4, 6));
  effects.add("poof", new Vec(4, 6));
  effects.add("sparkle", new Vec(8, 6));
  effects.add("hearts", new Vec(9, 6));

  update({
    particles: effects.particles(),
    clouds: effects.clouds(),
    spores: [new Vec(1, 1), new Vec(2, 1), new Vec(3, 1), new Vec(4, 1)],
    bossHazards: [],
    shots: [new Vec(5, 1), new Vec(6, 1)],
  });

  expect(counts(object)).toEqual({
    [SPARK]: 6 + 6 + 2,
    [CLOUD]: 1,
    [FLOWER]: 4,
    [HEART]: 4 + 3,
    [SPORE]: 4,
  });

  update(NOTHING);
  expect(counts(object)).toEqual({});
});

it("shows a sparkle in flight 1 unit wide at the height of a body, also on a ledge", async () => {
  // Everything right of x = 10 is half a unit higher.
  const heightAt = (col: number) => (col >= 10 ? 0.5 : 0);
  const { object, update } = await createEffectLayer(loadImage, { heightAt });

  update({ ...NOTHING, shots: [new Vec(5, 1), new Vec(12, 1)] });

  expect(pictures(object, SPARK)).toEqual([
    { middle: [5, expect.closeTo(0.5, 6), 1.5], width: 1, alpha: 1 },
    { middle: [12, expect.closeTo(1, 6), 1.5], width: 1, alpha: 1 },
  ]);
});

it("fades each poof on its own", async () => {
  const { object, update } = await createEffectLayer(loadImage);
  const effects = new Effects();
  effects.add("poof", new Vec(4, 6));
  effects.update(0.3);
  effects.add("poof", new Vec(8, 6));

  update({
    ...NOTHING,
    particles: effects.particles(),
    clouds: effects.clouds(),
  });

  const alphas = (image: string) =>
    pictures(object, image).map(({ alpha }) => alpha);
  expect(alphas(CLOUD)).toEqual([0.5, 1]);
  expect(alphas(FLOWER)).toEqual([0.5, 0.5, 0.5, 0.5, 1, 1, 1, 1]);
});

it("leaves out the bursts that there is no room for, but no sparkle in flight", async () => {
  const { object, update } = await createEffectLayer(loadImage);
  const effects = new Effects();
  for (let i = 0; i < 50; i++) {
    effects.add("pop", new Vec(i, 6));
    effects.add("poof", new Vec(i, 6));
  }

  update({
    ...NOTHING,
    particles: effects.particles(),
    clouds: effects.clouds(),
    shots: [new Vec(5, 1), new Vec(6, 1)],
  });

  expect(counts(object)).toEqual({
    [SPARK]: 64,
    [CLOUD]: 4,
    [FLOWER]: 16,
    [HEART]: 24,
  });
  const wide = pictures(object, SPARK).filter(({ width }) => width === 1);
  expect(wide).toHaveLength(2);
});

it.each([
  { boss: "grumbling_grub", from: "spit", to: "sulk" },
  { boss: "bristlecone", from: "shed", to: "dizzy" },
  { boss: "cranky_crab", from: "bubble_spit", to: "tired" },
  { boss: "queen_grumblebee", from: "spit", to: "rest" },
])(
  "shows exactly what the $boss has in the air, up to three at once, as large as it hurts, and none after its $from",
  async ({ boss: bossId, from, to }) => {
    const { object, update } = await createEffectLayer(loadImage);
    let ticks = 0;
    const clock = () => ticks / 60;
    const start = new Vec(20, 15);
    const boss = spawnBoss(bossId, "fighting", start, clock, "explorer")!;
    let most = 0;

    while (boss.stage() !== to) {
      // No round of a boss lasts this long.
      expect(ticks++).toBeLessThan(20 * 60);
      boss.update(new Vec(24, 15), new Rect(new Vec(0, 0), new Vec(40, 30)));
      const middles = boss.thrown().map(centreOf);
      const bossHazards = middles.map((middle) => ({ bossId, middle }));
      update({ ...NOTHING, bossHazards });

      if (middles.length === 0) {
        expect(counts(object)).toEqual({});
        continue;
      }
      expect(boss.stage()).toBe(from);
      most = Math.max(most, middles.length);
      expect(counts(object)).toEqual({ [CLOUD]: middles.length });
      pictures(object, CLOUD).forEach(({ middle, width }, i) => {
        // Half a unit up, over feet that are as far down on the floor plan.
        expect(middle[0]).toBeCloseTo(middles[i].x, 5);
        expect(middle[1]).toBeCloseTo(0.5, 5);
        expect(middle[2]).toBeCloseTo(middles[i].y + 0.5, 5);
        expect(width).toBeCloseTo(0.875, 5);
      });
    }

    expect(most).toBe(3);
    expect(counts(object)).toEqual({});
  },
);

it("shows what each boss throws in a colour of its own, with room for three of every boss", async () => {
  const { object, update } = await createEffectLayer(loadImage);
  const bossIds = [...BOSS_KINDS.keys()];

  update({
    ...NOTHING,
    bossHazards: bossIds.flatMap((bossId, row) =>
      [1, 2, 3].map((x) => ({ bossId, middle: new Vec(x, row) })),
    ),
  });

  const shown = tints(object, CLOUD);
  expect(shown).toHaveLength(12);
  const colours = bossIds.map((_, i) => [
    ...new Set(shown.slice(i * 3, i * 3 + 3)),
  ]);
  expect(colours.map(({ length }) => length)).toEqual([1, 1, 1, 1]);
  // White is the colour of a poof.
  expect(new Set(["ffffff", ...colours.flat()]).size).toBe(5);
});
