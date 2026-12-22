import { expect, it } from "vitest";
import { readMapName, readSettings } from "./settings";

it.each([
  { search: "", maxPixelRatio: 1.5, debug: false, demoWalk: false },
  { search: "?dpr=2", maxPixelRatio: 2, debug: false, demoWalk: false },
  { search: "?dpr=abc", maxPixelRatio: 1.5, debug: false, demoWalk: false },
  { search: "?dpr=", maxPixelRatio: 1.5, debug: false, demoWalk: false },
  { search: "?dpr=10", maxPixelRatio: 3, debug: false, demoWalk: false },
  { search: "?dpr=0", maxPixelRatio: 0.5, debug: false, demoWalk: false },
  { search: "?debug", maxPixelRatio: 1.5, debug: true, demoWalk: false },
  { search: "?debug=1", maxPixelRatio: 1.5, debug: true, demoWalk: false },
  { search: "?debug=0", maxPixelRatio: 1.5, debug: false, demoWalk: false },
  { search: "?demo=walk", maxPixelRatio: 1.5, debug: false, demoWalk: true },
  { search: "?demo", maxPixelRatio: 1.5, debug: false, demoWalk: false },
  { search: "?demo=run", maxPixelRatio: 1.5, debug: false, demoWalk: false },
])(
  "caps the pixel ratio at $maxPixelRatio with debug $debug and demo walk $demoWalk for the URL query '$search'",
  ({ search, maxPixelRatio, debug, demoWalk }) => {
    expect(readSettings(search)).toEqual({
      maxPixelRatio,
      debug,
      demoWalk,
      touchPad: false,
      guideArrow: true,
      lang: "sv",
    });
  },
);

it.each([
  { search: "?pad", touchPad: true },
  { search: "?pad=0", touchPad: false },
])(
  "sets the joystick to $touchPad for the URL query '$search'",
  ({ search, touchPad }) => {
    expect(readSettings(search).touchPad).toBe(touchPad);
  },
);

it.each([
  { search: "?arrow=0", guideArrow: false },
  { search: "?arrow", guideArrow: true },
  { search: "", guideArrow: true },
])(
  "sets the guide arrow to $guideArrow for the URL query '$search'",
  ({ search, guideArrow }) => {
    expect(readSettings(search).guideArrow).toBe(guideArrow);
  },
);

it.each([
  { search: "?lang=en", lang: "en" },
  { search: "?lang=sv", lang: "sv" },
  { search: "?lang=de", lang: "sv" },
  { search: "?lang", lang: "sv" },
  { search: "", lang: "sv" },
])("speaks $lang for the URL query '$search'", ({ search, lang }) => {
  expect(readSettings(search).lang).toBe(lang);
});

it.each([
  { search: "", name: "village" },
  { search: "?map=woods", name: "woods" },
  { search: "?map=", name: "village" },
  { search: "?map=../x", name: "village" },
])("opens the $name for the URL query '$search'", ({ search, name }) => {
  expect(readMapName(search)).toBe(name);
});
