import { createOfflineCache } from "./offlineCache";

// The service worker of the built game. tools/pwa/vitePlugin.ts bundles it as
// sw.js. A new one waits until no page of v2 is open, as browsers do by
// default: skipping the wait would delete the build that an open game still
// loads its maps from.

interface WorkerEvent extends Event {
  waitUntil(work: Promise<unknown>): void;
}

interface RequestEvent extends WorkerEvent {
  request: Request;
  respondWith(response: Promise<Response>): void;
}

/** The globals of a service worker that this file uses; a page has others. */
interface WorkerScope {
  registration: { scope: string };
  clients: { claim(): Promise<void> };
  addEventListener(
    type: "install" | "activate",
    listener: (event: WorkerEvent) => void,
  ): void;
  addEventListener(
    type: "fetch",
    listener: (event: RequestEvent) => void,
  ): void;
}

const worker = self as unknown as WorkerScope;

const offlineCache = createOfflineCache({
  caches,
  fetch,
  version: __BUILD_VERSION__,
  precache: __PRECACHE__,
  scope: worker.registration.scope,
});

worker.addEventListener("install", (event) => {
  event.waitUntil(offlineCache.install());
});

worker.addEventListener("activate", (event) => {
  // The claim takes the page of a first visit over from v1's worker, which
  // covers this folder too.
  event.waitUntil(offlineCache.activate().then(() => worker.clients.claim()));
});

worker.addEventListener("fetch", (event) => {
  const response = offlineCache.respond(event.request);
  if (response) {
    event.respondWith(response);
  }
});
