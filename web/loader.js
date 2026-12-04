// Downloads main.wasm and assets.pack side by side behind one progress bar,
// compiles the game, then waits for a tap on the play button before it
// starts. Starting from a tap lets the page go fullscreen and play the game's
// music and sounds, which browsers only allow in response to a user gesture.
'use strict';

(() => {
  const viewport =
    'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';

  const start = document.getElementById('start');
  const bar = document.getElementById('bar');
  const play = document.getElementById('play');
  const message = document.getElementById('message');
  const details = document.getElementById('details');

  // `make web` writes the byte sizes of main.wasm and assets.pack into the
  // page. Under wasmserve the placeholders stay, so the sizes come from the
  // responses.
  const sizeHints = {
    'main.wasm': Number(document.documentElement.dataset.wasmSize),
    'assets.pack': Number(document.documentElement.dataset.assetsSize),
  };

  // The game reads the pack's bytes from this global when it starts.
  const packGlobal = 'critterKingdomAssets';

  // Pinch zoom is off in the viewport tag, but Safari still zooms unless its
  // gesture events are cancelled. A long press must not open a menu either.
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  function showProgress(fraction) {
    const percent = Math.min(100, Math.round(fraction * 100));
    bar.firstElementChild.style.width = percent + '%';
    bar.setAttribute('aria-valuenow', String(percent));
  }

  // The downloads under way. Each has `total`: its size in bytes, undefined
  // until known, or 0 when the size cannot be known; and `loaded`: the bytes
  // read so far. The bar moves over the sum of all of them.
  const downloads = new Set();

  function track(url) {
    const hint = sizeHints[url];
    const download = { total: hint > 0 ? hint : undefined, loaded: 0 };
    downloads.add(download);
    return download;
  }

  function updateProgress() {
    let total = 0;
    let loaded = 0;
    for (const download of downloads) {
      if (download.total === undefined) {
        return;
      }
      if (download.total === 0) {
        bar.classList.add('waiting');
        return;
      }
      total += download.total;
      loaded += download.loaded;
    }
    bar.classList.remove('waiting');
    if (total) {
      showProgress(loaded / total);
    }
  }

  // fail replaces the loading screen with a message. When the game can be
  // retried, a tap anywhere reloads the page.
  function fail(text, detail, retry) {
    start.hidden = false;
    bar.hidden = true;
    play.hidden = true;
    message.textContent = text;
    if (detail) {
      details.textContent = detail;
      details.hidden = false;
    }
    if (retry) {
      start.classList.add('stopped');
      start.addEventListener('click', () => location.reload(), { once: true });
    }
  }

  async function httpError(url, resp) {
    const err = new Error(`${url}: ${resp.status} ${resp.statusText}`);
    err.detail = await resp.text().catch(() => '');
    return err;
  }

  // withProgress returns the body of resp as a stream that counts its bytes
  // into download as they arrive, or null when the browser gives no stream.
  function withProgress(resp, download) {
    let total = download.total || 0;
    // The Content-Length of a compressed response counts compressed bytes,
    // while the reader below counts bytes after decompression.
    if (!total && !resp.headers.has('Content-Encoding')) {
      total = Number(resp.headers.get('Content-Length')) || 0;
    }
    download.total = total;
    updateProgress();
    if (!resp.body) {
      return null;
    }

    const reader = resp.body.getReader();
    return new ReadableStream({
      async pull(controller) {
        const { done, value } = await reader.read();
        if (done) {
          controller.close();
          return;
        }
        download.loaded += value.byteLength;
        updateProgress();
        controller.enqueue(value);
      },
      cancel(reason) {
        return reader.cancel(reason);
      },
    });
  }

  // fetchWasm fetches main.wasm with progress. The response it returns is
  // always labelled application/wasm, so streaming compilation works
  // whatever type the server sent.
  async function fetchWasm(signal) {
    const url = 'main.wasm';
    const download = track(url);
    const resp = await fetch(url, { signal });
    if (!resp.ok) {
      throw await httpError(url, resp);
    }
    const headers = { 'Content-Type': 'application/wasm' };
    const body = withProgress(resp, download);
    return new Response(body || (await resp.arrayBuffer()), { headers });
  }

  // fetchPack fetches assets.pack with progress and returns its bytes. A 404
  // means a build that embeds its assets (`make serve`), which needs no pack,
  // so it returns null.
  async function fetchPack(signal) {
    const url = 'assets.pack';
    const download = track(url);
    const resp = await fetch(url, { signal });
    if (resp.status === 404) {
      downloads.delete(download);
      updateProgress();
      await resp.body?.cancel().catch(() => {});
      return null;
    }
    if (!resp.ok) {
      throw await httpError(url, resp);
    }
    const body = withProgress(resp, download);
    if (!body) {
      return new Uint8Array(await resp.arrayBuffer());
    }
    return new Uint8Array(await new Response(body).arrayBuffer());
  }

  async function instantiate(resp, importObject) {
    if (WebAssembly.instantiateStreaming) {
      return WebAssembly.instantiateStreaming(resp, importObject);
    }
    return WebAssembly.instantiate(await resp.arrayBuffer(), importObject);
  }

  // Tablets and phones get the whole screen. A desktop browser keeps its
  // window, which suits development next to an editor.
  function enterFullscreen() {
    if (!window.matchMedia('(pointer: coarse)').matches) {
      return;
    }
    const root = document.documentElement;
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!request) {
      return;
    }
    try {
      const pending = request.call(root);
      if (pending && pending.catch) {
        pending.catch(() => {});
      }
    } catch (e) {
      // Fullscreen is a nicety. The game runs in the page without it.
    }
  }

  // Ebitengine adds its own viewport tag when the game starts, which would
  // drop viewport-fit and the zoom limits. Keep every viewport tag on ours.
  function keepViewport() {
    const apply = () => {
      for (const meta of document.querySelectorAll('meta[name="viewport"]')) {
        if (meta.content !== viewport) {
          meta.content = viewport;
        }
      }
    };
    new MutationObserver(apply).observe(document.head, { childList: true });
  }

  function run(go, instance) {
    play.disabled = true;
    enterFullscreen();
    keepViewport();
    start.hidden = true;
    const stopped = (err) => {
      if (err) {
        console.error(err);
      }
      fail('The game stopped. Tap to start again.', '', true);
    };
    go.run(instance).then(() => stopped(), stopped);
  }

  async function load() {
    if (typeof WebAssembly !== 'object') {
      fail('This browser cannot run the game. Please try a newer one.', '', false);
      return;
    }
    if (typeof Go !== 'function') {
      fail('The game did not load. Tap to try again.', 'wasm_exec.js is missing.', true);
      return;
    }

    const go = new Go();
    // When one download fails, the other one stops too.
    const abort = new AbortController();
    let instance;
    let pack;
    try {
      [instance, pack] = await Promise.all([
        fetchWasm(abort.signal)
          .then((resp) => instantiate(resp, go.importObject))
          .then((result) => result.instance),
        fetchPack(abort.signal),
      ]);
    } catch (err) {
      abort.abort();
      console.error(err);
      fail('The game did not load. Tap to try again.', err.detail || String(err), true);
      return;
    }
    if (pack) {
      globalThis[packGlobal] = pack;
    }

    showProgress(1);
    bar.hidden = true;
    play.hidden = false;
    play.focus({ preventScroll: true });
    play.addEventListener('click', () => run(go, instance), { once: true });
  }

  // registerServiceWorker lets the game start offline after one online visit.
  // Workers need https or localhost, so on a plain http LAN address there is
  // none. The game runs the same without one, so a failure is only logged.
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      return;
    }
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch((err) => {
        console.warn('Service worker not registered:', err);
      });
    });
  }

  registerServiceWorker();
  load();
})();
