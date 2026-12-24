import { type PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import {
  clampFocus,
  createFollowCamera,
  easeFocus,
  groundFootprint,
} from "./followCamera";

describe("the point the camera looks at", () => {
  const footprint = { halfWidth: 5, far: 4, near: 3 };

  it.each([
    {
      name: "is the target in the middle of a large map",
      target: { x: 18, z: 12 },
      map: { cols: 40, rows: 30 },
      want: { x: 18, z: 12 },
    },
    {
      name: "stops where the view touches the top left of the map",
      target: { x: 0, z: 0 },
      map: { cols: 40, rows: 30 },
      want: { x: 5, z: 4 },
    },
    {
      name: "stops where the view touches the bottom right of the map",
      target: { x: 40, z: 30 },
      map: { cols: 40, rows: 30 },
      want: { x: 35, z: 27 },
    },
    {
      name: "is the middle of a map that is narrower than the view",
      target: { x: 1, z: 12 },
      map: { cols: 8, rows: 30 },
      want: { x: 4, z: 12 },
    },
    {
      name: "is the middle of a map that is lower than the view",
      target: { x: 18, z: 1 },
      map: { cols: 40, rows: 6 },
      want: { x: 18, z: 3 },
    },
  ])("$name", ({ target, map, want }) => {
    expect(clampFocus(target, map, footprint)).toEqual(want);
  });
});

it("sees further over the ground at the top of the picture than at the bottom", () => {
  // From √3 up and √3 behind, the edges of the picture look 30° and 60° down,
  // so they meet the ground 3 and 1 in front of the camera.
  const footprint = groundFootprint(30, 2, 45, Math.sqrt(6));

  expect(footprint.far).toBeCloseTo(1.26795, 5);
  expect(footprint.near).toBeCloseTo(0.73205, 5);
  expect(footprint.halfWidth).toBeCloseTo(1.79315, 5);
});

describe("easing towards the goal", () => {
  const start = { x: 0, z: 10 };
  const goal = { x: 8, z: 4 };

  it("arrives after many ticks without ever passing the goal", () => {
    let focus = start;
    for (let i = 0; i < 300; i++) {
      focus = easeFocus(focus, goal, 1 / 60);
      expect(focus.x).toBeLessThanOrEqual(8);
      expect(focus.z).toBeGreaterThanOrEqual(4);
    }

    expect(focus.x).toBeCloseTo(8, 5);
    expect(focus.z).toBeCloseTo(4, 5);
  });

  it("goes as far in two ticks as in one of twice the length", () => {
    const twoTicks = easeFocus(easeFocus(start, goal, 0.1), goal, 0.1);
    const oneTick = easeFocus(start, goal, 0.2);

    expect(twoTicks.x).toBeCloseTo(oneTick.x, 10);
    expect(twoTicks.z).toBeCloseTo(oneTick.z, 10);
  });
});

describe("the follow camera", () => {
  /** Where a point on the ground is drawn: from -1 to 1, right and up. */
  function drawnAt(camera: PerspectiveCamera, x: number, z: number) {
    camera.updateMatrixWorld();
    return new Vector3(x, 0, z).project(camera);
  }

  function villageCamera() {
    const follow = createFollowCamera({ cols: 40, rows: 30 });
    follow.resize(1024, 768);
    return follow;
  }

  it("jumps to its target with snap, and has it in the middle of the picture", () => {
    const follow = villageCamera();
    follow.setTarget({ x: 25, z: 12 });
    follow.snap();
    follow.apply(0);

    const target = drawnAt(follow.camera, 25, 12);
    expect(target.x).toBeCloseTo(0, 10);
    expect(target.y).toBeCloseTo(0, 10);
  });

  it("draws the focus between the last two ticks", () => {
    const follow = villageCamera();
    follow.setTarget({ x: 15, z: 15 });
    follow.snap();
    follow.setTarget({ x: 25, z: 15 });
    follow.update(0.1);
    follow.update(0.1);

    // From 15 to 25, one tick goes 0.451188 of the way and two go 0.698806.
    follow.apply(0);
    expect(follow.camera.position.x).toBeCloseTo(19.51188, 5);
    follow.apply(0.5);
    expect(follow.camera.position.x).toBeCloseTo(20.74997, 5);
    follow.apply(1);
    expect(follow.camera.position.x).toBeCloseTo(21.98806, 5);
  });

  it("has the corner of the map in the corner of the picture when its target is there", () => {
    const follow = villageCamera();
    follow.setTarget({ x: 0, z: 0 });
    follow.snap();
    follow.apply(0);

    const topLeft = drawnAt(follow.camera, 0, 0);
    expect(topLeft.x).toBeCloseTo(-1, 10);
    expect(topLeft.y).toBeCloseTo(1, 10);
  });

  it("has the bottom edge of the map at the bottom of the picture after easing towards it", () => {
    const follow = villageCamera();
    follow.setTarget({ x: 20, z: 30 });
    follow.update(10);
    follow.apply(1);

    expect(drawnAt(follow.camera, 20, 30).y).toBeCloseTo(-1, 10);
  });

  it("stays inside the map when the window gets wider, also before the next tick", () => {
    const follow = villageCamera();
    follow.setTarget({ x: 0, z: 0 });
    follow.snap();
    follow.resize(1600, 768);
    follow.apply(0.5);

    expect(drawnAt(follow.camera, 0, 0).x).toBeCloseTo(-1, 10);
  });

  it.each([
    { name: "level with it", target: { x: 23, z: 15 } },
    { name: "up and to the side", target: { x: 17.9, z: 12.9 } },
  ])(
    "keeps the critter in the picture of an upright phone while it looks $name",
    ({ target }) => {
      const follow = createFollowCamera({ cols: 40, rows: 30 });
      follow.resize(390, 844);
      follow.setTarget(target, { x: 20, z: 15 });
      follow.snap();
      follow.apply(0);

      // Half a unit to each side of its middle, the critter is still in sight.
      for (const x of [19.5, 20.5]) {
        expect(Math.abs(drawnAt(follow.camera, x, 15).x)).toBeLessThan(1);
      }
    },
  );

  it("looks right at its target on a tablet that shows the critter as well", () => {
    const follow = villageCamera();
    follow.setTarget({ x: 23, z: 15 }, { x: 20, z: 15 });
    follow.snap();
    follow.apply(0);

    expect(drawnAt(follow.camera, 23, 15).x).toBeCloseTo(0, 10);
  });

  it("still finds its target after the page had no size for a while", () => {
    const follow = villageCamera();
    follow.setTarget({ x: 25, z: 12 });
    follow.snap();
    follow.resize(0, 0);
    follow.resize(1024, 768);
    follow.apply(0);

    expect(drawnAt(follow.camera, 25, 12).x).toBeCloseTo(0, 10);
  });
});
