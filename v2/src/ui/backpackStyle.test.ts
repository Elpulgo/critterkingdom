import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync(new URL("./ui.css", import.meta.url), "utf8").replace(
  /\/\*.*?\*\//gs,
  "",
);

/** What the rules for exactly this selector set; the last one counts. */
function stylesOf(selector: string): Record<string, string> {
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(
    ([, selectors]) =>
      selectors
        .split(",")
        .map((one) => one.trim())
        .includes(selector),
  );
  return Object.fromEntries(
    rules
      .flatMap(([, , declarations]) => declarations.split(";"))
      .filter((declaration) => declaration.includes(":"))
      .map((declaration) => {
        const colon = declaration.indexOf(":");
        return [
          declaration.slice(0, colon).trim(),
          declaration.slice(colon + 1).trim(),
        ];
      }),
  );
}

it.each([
  { part: "a hat or a weapon", selector: ".backpack-tile", atLeast: 96 },
  { part: "another item", selector: ".backpack-item", atLeast: 96 },
  { part: "the close button", selector: ".backpack-close", atLeast: 64 },
])(
  "$part in the backpack is at least $atLeast CSS pixels wide and high",
  ({ selector, atLeast }) => {
    const styles = stylesOf(selector);

    for (const side of ["min-width", "min-height"]) {
      expect(styles[side]).toMatch(/^\d+px$/);
      expect(parseInt(styles[side])).toBeGreaterThanOrEqual(atLeast);
    }
  },
);

it("an item that cannot be pressed looks neither like a button nor greyed out", () => {
  const styles = stylesOf(".backpack-item");

  expect(Object.keys(styles)).not.toHaveLength(0);
  // Any of these would fade it, grey it or draw the button around it.
  expect(Object.keys(styles).join()).not.toMatch(
    /opacity|filter|color|background|border/,
  );
});
