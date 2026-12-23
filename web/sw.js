// Service worker that lets the game start with no network after one online
// visit. It stores the whole bundle on install, then answers every request
// from the network first, so an online visit always gets the newest build,
// and falls back to the stored copy only when the network fails.
'use strict';

const CACHE = 'critter-kingdom-v2';
const CACHE_PREFIX = 'critter-kingdom-';

// The other version of the game, which has a service worker and a cache of its
// own. This worker covers its folder too, but must leave it alone.
const V2_FOLDER = new URL('v2/', self.location.href).href;

// Every file of the bundle, relative to this script. Keep one plain string
// per line: pwa_test.go reads this list. `./` stands for the page, because
// wasmserve answers index.html with a page of its own.
const PRECACHE = [
  './',
  'loader.js',
  'wasm_exec.js',
  'main.wasm',
  'assets.pack',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

// The asset pack. `make serve` builds a game that embeds its assets and
// serves no pack, so a 404 for it is no reason to give up working offline.
const PACK = 'assets.pack';

self.addEventListener('install', (event) => {
  // A new worker takes over at once. Network-first means it never serves a
  // build older than the one it just fetched.
  self.skipWaiting();
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(PRECACHE.filter((url) => url !== PACK));
      await precachePack(cache);
    })(),
  );
});

// precachePack stores the asset pack, if the server has one.
async function precachePack(cache) {
  const response = await fetch(PACK);
  if (response.status === 404) {
    return;
  }
  if (!response.ok) {
    throw new Error(`${PACK}: ${response.status} ${response.statusText}`);
  }
  await cache.put(PACK, response);
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

// fromCache answers a request the network could not. The start URL can carry
// a query (?pad=1) or name index.html, so a page load falls back to `./`.
async function fromCache(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) {
    return cached;
  }
  if (request.mode === 'navigate') {
    const page = await caches.match('./');
    if (page) {
      return page;
    }
  }
  return Response.error();
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) {
    return;
  }
  if (request.url.startsWith(V2_FOLDER)) {
    return;
  }

  event.respondWith(
    (async () => {
      let response;
      try {
        response = await fetch(request);
      } catch (err) {
        return fromCache(request);
      }
      if (response.ok) {
        // Store a copy and hand back the original untouched, so loader.js
        // still sees the body stream and headers for its progress bar.
        const copy = response.clone();
        event.waitUntil(
          caches
            .open(CACHE)
            .then((cache) => cache.put(request, copy))
            .catch((err) => console.warn('Could not cache', request.url, err)),
        );
      }
      return response;
    })(),
  );
});
