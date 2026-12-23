import { expect, it } from "vitest";
import { Rect, Vec } from "../rules/geom/geom";
import { foxPlaces, readArtSpikeSettings } from "./artSpikeSettings";

it.each([
  { search: "", count: 1 },
  { search: "?count=30", count: 30 },
  { search: "?count=0", count: 1 },
  { search: "?count=31", count: 1 },
  { search: "?count=2.5", count: 1 },
  { search: "?count=many", count: 1 },
])("shows $count foxes for the URL query '$search'", ({ search, count }) => {
  expect(readArtSpikeSettings(search)).toEqual({ count });
});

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
