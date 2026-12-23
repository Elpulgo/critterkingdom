import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";

const V1_FOLDER = "https://critters.test/critterkingdom/";

it("leaves v2's files to v2: v1's worker neither answers nor stores them", async () => {
  const browser = startV1Worker();

  const answer = await browser.request(`${V1_FOLDER}v2/index.html`);

  expect(answer).toBeUndefined();
  expect(browser.stored).toEqual([]);
});

it("still answers and stores v1's own files", async () => {
  const browser = startV1Worker();
  const url = `${V1_FOLDER}main.wasm`;

  const answer = await browser.request(url);

  expect(await answer?.text()).toBe(`content of ${url}`);
  expect(browser.stored).toEqual([url]);
});

/**
 * Runs web/sw.js as a classic script. Stands in for the browser: the worker's
 * globals, Cache Storage and a network that has every file.
 */
function startV1Worker() {
  type Listener = (event: object) => void;
  const listeners = new Map<string, Listener>();
  const stored: string[] = [];
  const self = {
    location: new URL("sw.js", V1_FOLDER),
    addEventListener: (type: string, listener: Listener) =>
      void listeners.set(type, listener),
  };
  const caches = {
    open: async () => ({
      put: async (request: Request) => void stored.push(request.url),
    }),
  };
  const fetch = async (request: Request) =>
    new Response(`content of ${request.url}`);

  const code = readFileSync(
    new URL("../../../web/sw.js", import.meta.url),
    "utf8",
  );
  runInNewContext(code, { self, caches, fetch, URL, Response, console });

  return {
    stored,
    /** What the worker answers a request with, once it has stored its copy. */
    async request(url: string) {
      let answer: Promise<Response> | undefined;
      const work: Promise<unknown>[] = [];
      listeners.get("fetch")?.({
        request: new Request(url),
        respondWith: (response: Promise<Response>) => void (answer = response),
        waitUntil: (promise: Promise<unknown>) => void work.push(promise),
      });
      const response = await answer;
      await Promise.all(work);
      return response;
    },
  };
}
