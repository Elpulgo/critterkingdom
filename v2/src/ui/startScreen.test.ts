// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { createStartScreen } from "./startScreen";

function createStartTest() {
  let starts = 0;
  const { element, setProgress, setReady } = createStartScreen({
    label: "Spela!",
    onStart: () => starts++,
  });
  const button = element.querySelector("button")!;
  const bar = element.querySelector<HTMLElement>('[role="progressbar"]')!;
  return { button, bar, setProgress, setReady, starts: () => starts };
}

it("a press before the game is ready does not start it", () => {
  const { button, setReady, starts } = createStartTest();

  button.click();

  expect(starts()).toBe(0);

  setReady();
  button.click();

  expect(starts()).toBe(1);
});

it("two presses in a row start the game once", () => {
  const { button, setReady, starts } = createStartTest();
  setReady();

  button.click();
  button.click();

  expect(starts()).toBe(1);
});

it.each([
  { fraction: 0, percent: "0" },
  { fraction: 0.426, percent: "43" },
  { fraction: 1, percent: "100" },
  { fraction: -0.5, percent: "0" },
  { fraction: 1.5, percent: "100" },
])(
  "the bar tells $percent whole percent for a loaded fraction of $fraction",
  ({ fraction, percent }) => {
    const { bar, setProgress } = createStartTest();
    // Not where the bar starts, so that 0 has to be told too.
    setProgress(0.2);

    setProgress(fraction);

    expect(bar.getAttribute("aria-valuenow")).toBe(percent);
  },
);

it("the bar is gone for good once the game can be started", () => {
  const { bar, setProgress, setReady } = createStartTest();
  setProgress(0.5);

  expect(bar.hidden).toBe(false);

  setReady();

  expect(bar.hidden).toBe(true);

  setProgress(1);

  expect(bar.hidden).toBe(true);
});
