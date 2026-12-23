/**
 * What every cache of v2 is named with, before the version of its build. Cache
 * Storage is shared with v1, whose worker deletes every cache that starts with
 * its own prefix, so this one must never start with that.
 */
export const CACHE_PREFIX = "critterkingdom.v2.cache.";

type OpenCache = Pick<Cache, "match" | "put">;

/** The part of the browser's Cache Storage that the offline cache uses. */
export interface CacheStore {
  open(name: string): Promise<OpenCache>;
  has(name: string): Promise<boolean>;
  keys(): Promise<string[]>;
  delete(name: string): Promise<boolean>;
}

export interface OfflineCacheOptions {
  caches: CacheStore;
  fetch: typeof fetch;
  /** Names the build. Builds that differ in any file have different versions. */
  version: string;
  /** Every file of the build, relative to the scope, with the page as "./". */
  precache: readonly string[];
  /** The absolute URL of the folder the worker controls, with its last "/". */
  scope: string;
}

export interface OfflineCache {
  /** Stores the whole build. Rejects when any file of it cannot be stored. */
  install(): Promise<void>;
  /** Deletes the other builds, so no page may still be using one of them. */
  activate(): Promise<void>;
  /** Answers a request, or gives undefined to leave it to the browser. */
  respond(request: Request): Promise<Response> | undefined;
}

/**
 * Keeps one build of the game for playing without a network. Each build has a
 * cache of its own, so installing a new one does not touch the build that an
 * open game still loads its maps from.
 */
export function createOfflineCache({
  caches,
  fetch,
  version,
  precache,
  scope,
}: OfflineCacheOptions): OfflineCache {
  const cacheName = CACHE_PREFIX + version;
  const pageUrl = new URL("./", scope).href;

  async function store(cache: OpenCache, path: string): Promise<void> {
    const url = new URL(path, scope).href;
    // It is there when only the worker's code changed. The build may be in use
    // then, and the server may have a newer one by now, so it stays as it is.
    if (await cache.match(url)) {
      return;
    }
    // "reload" goes past the HTTP cache, which may hold the page of an older
    // build.
    const response = await fetch(url, { cache: "reload" });
    if (!response.ok) {
      throw new Error(`${url}: ${response.status} ${response.statusText}`);
    }
    await cache.put(url, response);
  }

  async function answer(request: Request): Promise<Response> {
    const url = request.mode === "navigate" ? pageUrl : request.url;
    const cache = await caches.open(cacheName);
    // A file of the build is the same whatever the request's headers are.
    const cached = await cache.match(url, { ignoreVary: true });
    return cached ?? fetch(request);
  }

  return {
    async install() {
      try {
        // Opened only once: opening it again would bring it back, empty, when
        // a build that waited for its turn is activated and deletes it.
        const cache = await caches.open(cacheName);
        await Promise.all(precache.map((path) => store(cache, path)));
        if (!(await caches.has(cacheName))) {
          throw new Error(`${cacheName} was deleted during the install`);
        }
      } catch (error) {
        // This cannot be the build in use: that one is complete, so nothing of
        // it is fetched and nothing fails.
        await caches.delete(cacheName);
        throw error;
      }
    },

    async activate() {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== cacheName)
          .map((name) => caches.delete(name)),
      );
    },

    respond(request) {
      if (request.method !== "GET" || !request.url.startsWith(scope)) {
        return undefined;
      }
      return answer(request);
    },
  };
}
