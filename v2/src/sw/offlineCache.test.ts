import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import {
  CACHE_PREFIX,
  type CacheStore,
  createOfflineCache,
} from "./offlineCache";

const SCOPE = "https://critters.test/game/v2/";

/** The files of two builds: a new build has a new page and new hashed names. */
const OLD_BUILD = {
  "./": "old page",
  "assets/game-1111.js": "old game",
  "assets/meadow-1111.tmj": "old meadow",
};
const NEW_BUILD = {
  "./": "new page",
  "assets/game-2222.js": "new game",
  "assets/meadow-2222.tmj": "new meadow",
};

let storage: ReturnType<typeof fakeCacheStorage>;
let server: ReturnType<typeof fakeServer>;

beforeEach(() => {
  storage = fakeCacheStorage();
  server = fakeServer();
});

describe("playing without a network", () => {
  it("answers the page and every file of the build after the install", async () => {
    const worker = workerOf("old", OLD_BUILD);
    server.deploy(OLD_BUILD);
    await worker.install();
    server.goOffline();

    expect(await answers(worker, OLD_BUILD)).toEqual(OLD_BUILD);
    const start = navigation("?map=meadow&debug");
    expect(await textOf(worker.respond(start))).toBe("old page");
  });

  it("asks the network for a file outside the build, and does not store it", async () => {
    const worker = workerOf("old", OLD_BUILD);
    server.deploy({ ...OLD_BUILD, "extra.json": "extra" });
    await worker.install();

    const extra = new Request(`${SCOPE}extra.json`);
    expect(await textOf(worker.respond(extra))).toBe("extra");

    server.goOffline();
    await expect(worker.respond(extra)).rejects.toThrow("offline");
  });

  it.each([
    ["is not a GET", `${SCOPE}assets/game-1111.js`, "POST"],
    ["is on another origin", "https://other.test/game/v2/", "GET"],
    ["is for v1, outside the scope", "https://critters.test/game/", "GET"],
  ])("leaves a request alone that %s", async (_reason, url, method) => {
    const worker = workerOf("old", OLD_BUILD);
    server.deploy(OLD_BUILD);
    await worker.install();

    expect(worker.respond(new Request(url, { method }))).toBeUndefined();
  });
});

describe("replacing an older build", () => {
  beforeEach(async () => {
    server.deploy(OLD_BUILD);
    await workerOf("old", OLD_BUILD).install();
  });

  it("keeps the older build complete for the game that is open", async () => {
    server.deploy(NEW_BUILD);
    await workerOf("new", NEW_BUILD).install();
    server.goOffline();

    const older = workerOf("old", OLD_BUILD);
    expect(await answers(older, OLD_BUILD)).toEqual(OLD_BUILD);
  });

  it("gives up when a file is missing, and leaves the build in use as it was", async () => {
    server.deploy({ ...NEW_BUILD, "assets/meadow-2222.tmj": undefined });

    await expect(workerOf("new", NEW_BUILD).install()).rejects.toThrow(
      "meadow-2222.tmj: 404",
    );

    server.goOffline();
    expect(await storage.keys()).toEqual(["critterkingdom.v2.cache.old"]);
    const older = workerOf("old", OLD_BUILD);
    expect(await answers(older, OLD_BUILD)).toEqual(OLD_BUILD);
  });

  it("leaves the build in use as it was when only the worker's code is new", async () => {
    server.deploy(NEW_BUILD);
    const sameBuild = workerOf("old", OLD_BUILD);

    await sameBuild.install();

    server.goOffline();
    expect(await answers(sameBuild, OLD_BUILD)).toEqual(OLD_BUILD);
  });

  it("gives up when another build is activated during the install", async () => {
    server.deploy(NEW_BUILD);
    const waiting = workerOf("old", OLD_BUILD);
    server.beforeAnswer = () => waiting.activate();

    await expect(workerOf("new", NEW_BUILD).install()).rejects.toThrow(
      "deleted during the install",
    );
  });

  it("deletes only the older builds of v2 when the new one takes over", async () => {
    await storage.open("critter-kingdom-v2");
    await storage.open("another-app");
    server.deploy(NEW_BUILD);
    const newer = workerOf("new", NEW_BUILD);
    await newer.install();

    await newer.activate();

    expect((await storage.keys()).sort()).toEqual([
      "another-app",
      "critter-kingdom-v2",
      "critterkingdom.v2.cache.new",
    ]);
  });
});

it("names v2's caches so that v1's worker does not delete them", () => {
  const v1Worker = readFileSync(
    new URL("../../../web/sw.js", import.meta.url),
    "utf8",
  );
  // Every name starts with "", so this fails when v1's prefix is not found.
  const v1Prefix = /const CACHE_PREFIX = '(.+)';/.exec(v1Worker)?.[1] ?? "";

  expect(CACHE_PREFIX.startsWith(v1Prefix)).toBe(false);
});

type Build = Record<string, string | undefined>;

function workerOf(version: string, build: Build) {
  return createOfflineCache({
    caches: storage,
    fetch: server.fetch,
    version,
    precache: Object.keys(build),
    scope: SCOPE,
  });
}

/** What the worker answers for every file of the build. */
async function answers(worker: ReturnType<typeof workerOf>, build: Build) {
  const entries = Object.keys(build).map(async (path) => {
    const request = path === "./" ? navigation() : new Request(SCOPE + path);
    return [path, await textOf(worker.respond(request))];
  });
  return Object.fromEntries(await Promise.all(entries));
}

/** The request of a page load, which only a browser can make. */
function navigation(query = "") {
  const request = new Request(SCOPE + query);
  return Object.defineProperty(request, "mode", { value: "navigate" });
}

async function textOf(response: Promise<Response> | undefined) {
  return (await response)?.text();
}

/** Stands in for the browser's Cache Storage. */
function fakeCacheStorage(): CacheStore {
  const caches = new Map<string, Map<string, Response>>();
  return {
    async open(name) {
      const files = caches.get(name) ?? new Map<string, Response>();
      caches.set(name, files);
      return {
        match: async (url) => files.get(String(url))?.clone(),
        put: async (url, response) => void files.set(String(url), response),
      };
    },
    has: async (name) => caches.has(name),
    keys: async () => [...caches.keys()],
    delete: async (name) => caches.delete(name),
  };
}

/** Stands in for the network, and for the site that serves v2. */
function fakeServer() {
  let files: Build | undefined;
  const server = {
    beforeAnswer: async () => {},
    /** Puts a build on the site, in place of the one before. */
    deploy(build: Build) {
      files = build;
    },
    goOffline() {
      files = undefined;
    },
    async fetch(input: RequestInfo | URL) {
      await server.beforeAnswer();
      if (!files) {
        throw new TypeError("offline");
      }
      const url = input instanceof Request ? input.url : String(input);
      const content = files[url.slice(SCOPE.length) || "./"];
      return new Response(content, { status: content ? 200 : 404 });
    },
  };
  return server;
}
