import { expect, it } from "vitest";
import { createLoadProgress } from "./loadProgress";

it("the progress never goes back when the parts report out of step", () => {
  const reports: number[] = [];
  const { content, firstMap } = createLoadProgress((f) => reports.push(f));

  firstMap(0.5);
  content(0.5);
  firstMap(0.25);
  content(0.75);
  firstMap(1);
  content(1);

  expect(reports[0]).toBe(0);
  expect(reports).toEqual(reports.toSorted((a, b) => a - b));
});

it.each([
  { first: "content", last: "firstMap" },
  { first: "firstMap", last: "content" },
] as const)(
  "the game is not fully loaded with only the $first part done",
  ({ first, last }) => {
    let shown = 0;
    const progress = createLoadProgress((fraction) => (shown = fraction));

    progress[first](1);
    progress[last](0.99);

    expect(shown).toBeLessThan(1);

    progress[last](1);

    expect(shown).toBe(1);
  },
);
