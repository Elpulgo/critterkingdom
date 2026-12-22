import { expect, it } from "vitest";
import { paletteCssVariables } from "./theme";

it("every palette colour is a kebab-case CSS variable with a six-digit hex value", () => {
  const variables = paletteCssVariables();

  expect(Object.keys(variables)).toHaveLength(32);
  for (const [name, value] of Object.entries(variables)) {
    expect(name).toMatch(/^--color(-[a-z]+)+$/);
    expect(value).toMatch(/^#[0-9a-f]{6}$/);
  }
  expect(variables).toMatchObject({
    "--color-ink": "#181425",
    "--color-deep-water-blue": "#124e89",
    // Its number starts with zeros.
    "--color-pond-blue": "#0099db",
  });
});
