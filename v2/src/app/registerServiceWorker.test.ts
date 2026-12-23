import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { registerServiceWorker } from "./registerServiceWorker";

const PRODUCTION = { enabled: true, baseUrl: "/game/v2/" };
const DEVELOPMENT = { enabled: false, baseUrl: "/" };

let warnings: unknown[][];

beforeEach(() => {
  warnings = [];
  // Stands in for the browser's console, and keeps the test's output clean.
  vi.spyOn(console, "warn").mockImplementation((...args) => {
    warnings.push(args);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

it.each([
  { build: "production", options: PRODUCTION, urls: ["/game/v2/sw.js"] },
  { build: "development", options: DEVELOPMENT, urls: [] },
])("in $build the game registers $urls", async ({ options, urls }) => {
  const browser = fakeBrowser();

  await registerServiceWorker(browser, options);

  expect(browser.registered).toEqual(urls);
});

it("only warns when the browser refuses the worker", async () => {
  const refusal = new Error("refused");

  await registerServiceWorker(fakeBrowser(refusal), PRODUCTION);

  expect(warnings).toEqual([[expect.any(String), refusal]]);
});

it("does nothing, without a warning, in a browser without workers", async () => {
  await registerServiceWorker({}, PRODUCTION);

  expect(warnings).toEqual([]);
});

/** Stands in for the browser's navigator, which registers workers. */
function fakeBrowser(refusal?: Error) {
  const registered: string[] = [];
  return {
    registered,
    serviceWorker: {
      async register(url: string) {
        if (refusal) {
          throw refusal;
        }
        registered.push(url);
      },
    },
  };
}
