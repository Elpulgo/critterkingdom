import { expect, it } from "vitest";
import { Rect, Vec } from "../rules/geom/geom";
import {
  findGltfFox,
  foxPlaces,
  readArtSpikeSettings,
  slotsOf,
} from "./artSpikeSettings";

const ALL = ["sprite", "primitives", "gltf"];

it.each([
  { search: "", styles: ALL, count: 1 },
  { search: "?style=sprite", styles: ["sprite"], count: 1 },
  { search: "?style=primitives", styles: ["primitives"], count: 1 },
  { search: "?style=gltf", styles: ["gltf"], count: 1 },
  { search: "?style=clay", styles: ALL, count: 1 },
  { search: "?style=", styles: ALL, count: 1 },
  { search: "?style=sprite&count=30", styles: ["sprite"], count: 30 },
  { search: "?count=1", styles: ALL, count: 1 },
  { search: "?count=0", styles: ALL, count: 1 },
  { search: "?count=31", styles: ALL, count: 1 },
  { search: "?count=-5", styles: ALL, count: 1 },
  { search: "?count=2.5", styles: ALL, count: 1 },
  { search: "?count=many", styles: ALL, count: 1 },
  { search: "?count=", styles: ALL, count: 1 },
])(
  "shows $count of $styles for the URL query '$search'",
  ({ search, styles, count }) => {
    expect(readArtSpikeSettings(search)).toEqual({ styles, count });
  },
);

it.each([
  { shape: "wide", count: 1, area: new Rect(new Vec(10, 20), new Vec(20, 26)) },
  { shape: "wide", count: 7, area: new Rect(new Vec(10, 20), new Vec(20, 26)) },
  {
    shape: "wide",
    count: 30,
    area: new Rect(new Vec(10, 20), new Vec(20, 26)),
  },
  {
    shape: "narrow",
    count: 30,
    area: new Rect(new Vec(10, 20), new Vec(11, 28)),
  },
])("gives $count foxes a spot each inside a $shape view", ({ count, area }) => {
  const places = foxPlaces(count, area);

  expect(places.filter((place) => area.contains(place))).toHaveLength(count);
  expect(new Set(places.map(({ x, y }) => `${x} ${y}`)).size).toBe(count);
});

it("keeps the foxes of styles that stand side by side apart", () => {
  const view = new Rect(new Vec(10, 20), new Vec(19, 26));

  const middles = slotsOf(view, 3).map((slot) => foxPlaces(1, slot)[0]);

  expect(middles).toEqual([
    new Vec(11.5, 23),
    new Vec(14.5, 23),
    new Vec(17.5, 23),
  ]);
});

it("loads the Blender fox only once its file is among the assets", () => {
  const sprite = { "sprites/critters/fox/fox.png": { url: "a", bytes: 1 } };
  const model = { "models/fox.glb": { url: "b", bytes: 1 } };

  expect(findGltfFox(sprite)).toBeUndefined();
  expect(findGltfFox({ ...sprite, ...model })).toBe("models/fox.glb");
});
