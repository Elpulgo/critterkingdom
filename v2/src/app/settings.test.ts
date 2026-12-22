import { expect, it } from "vitest";
import { readMapName, readSettings } from "./settings";

it.each([
  { search: "", maxPixelRatio: 1.5, debug: false },
  { search: "?dpr=2", maxPixelRatio: 2, debug: false },
  { search: "?dpr=abc", maxPixelRatio: 1.5, debug: false },
  { search: "?dpr=", maxPixelRatio: 1.5, debug: false },
  { search: "?dpr=10", maxPixelRatio: 3, debug: false },
  { search: "?dpr=0", maxPixelRatio: 0.5, debug: false },
  { search: "?debug", maxPixelRatio: 1.5, debug: true },
  { search: "?debug=1", maxPixelRatio: 1.5, debug: true },
  { search: "?debug=0", maxPixelRatio: 1.5, debug: false },
])(
  "caps the pixel ratio at $maxPixelRatio with debug $debug for the URL query '$search'",
  ({ search, maxPixelRatio, debug }) => {
    expect(readSettings(search)).toEqual({ maxPixelRatio, debug });
  },
);

it.each([
  { search: "", name: "village" },
  { search: "?map=woods", name: "woods" },
  { search: "?map=", name: "village" },
  { search: "?map=../x", name: "village" },
])("opens the $name for the URL query '$search'", ({ search, name }) => {
  expect(readMapName(search)).toBe(name);
});
