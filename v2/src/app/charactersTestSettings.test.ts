import { expect, it } from "vitest";
import { momentAt, readCharactersTestSettings } from "./charactersTestSettings";

const ALL = ["playable", "villager", "wild", "enemy", "boss"];

it.each([
  { search: "", want: { kinds: ALL } },
  { search: "?kind=boss", want: { kinds: ["boss"] } },
  { search: "?kind=dragon", want: { kinds: ALL } },
  { search: "?coat=grey", want: { kinds: ALL, coatId: "grey" } },
  { search: "?coat=plaid", want: { kinds: ALL } },
  {
    search: "?kind=wild&hat=leaf_crown&emote=heart",
    want: { kinds: ["wild"], hat: "leaf_crown", emote: "heart" },
  },
])("reads what to show from the URL query '$search'", ({ search, want }) => {
  expect(readCharactersTestSettings(search)).toEqual(want);
});

it.each([
  { second: 0, animation: "idle", face: "default", facing: "down" },
  { second: 3.9, animation: "idle", face: "default", facing: "down" },
  { second: 4, animation: "idle", face: "happy", facing: "down" },
  { second: 6, animation: "idle", face: "closed", facing: "down" },
  { second: 8, animation: "walk", face: "default", facing: "down" },
  { second: 10, animation: "swing", face: "default", facing: "down" },
  { second: 12, animation: "hurt", face: "default", facing: "down" },
  { second: 15.9, animation: "nap", face: "default", facing: "down" },
  { second: 16, animation: "idle", face: "default", facing: "right" },
  { second: 32, animation: "idle", face: "default", facing: "up" },
  { second: 48, animation: "idle", face: "default", facing: "left" },
])(
  "plays $animation with the $face face, facing $facing, at second $second",
  ({ second, ...want }) => {
    expect(momentAt(second)).toMatchObject(want);
    // Four sides of 16 seconds each make a whole round.
    expect(momentAt(second + 64)).toMatchObject(want);
  },
);

it("walks and acts only while that animation plays, and swings every second", () => {
  expect(momentAt(1)).toMatchObject({ walking: false, action: undefined });
  expect(momentAt(9)).toMatchObject({ walking: true, action: undefined });
  expect(momentAt(11.25)).toMatchObject({
    walking: false,
    action: { name: "swing", seconds: 0.25 },
  });
});
