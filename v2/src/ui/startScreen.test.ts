// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { createStartScreen } from "./startScreen";

function createStartTest() {
  let starts = 0;
  const { element, setReady } = createStartScreen({
    label: "Spela!",
    onStart: () => starts++,
  });
  const button = element.querySelector("button")!;
  return { button, setReady, starts: () => starts };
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
