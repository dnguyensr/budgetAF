// SPDX-License-Identifier: GPL-3.0-or-later
/* budgetAF service worker, generated at build time by scripts/build-sw.mjs. */
/* eslint-disable */
const VERSION = '__VERSION__';
const CACHE = `budgetaf-${VERSION}`;
/** Every file the app needs, relative to the service worker's scope. */
const PRECACHE = __PRECACHE__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('budgetaf-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // Pages: network first so updates arrive promptly; the cached copy when offline. The app
    // page is kept under './' whatever its query string; any other pages
    // under their own URL, so visiting one never replaces the app.
    const url = new URL(request.url);
    const isApp = url.pathname === new URL('./', self.registration.scope).pathname;
    const key = isApp ? './' : url.origin + url.pathname;
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(key, copy));
          }
          return response;
        })
        .catch(() =>
          caches
            .match(key, { ignoreVary: true })
            .then((cached) => cached || caches.match('./', { ignoreVary: true })),
        ),
    );
    return;
  }

  // Hashed assets never change, so the cache wins; anything else is fetched and remembered.
  // ignoreVary: servers send Vary (Origin, Accept-Encoding) and module scripts are requested
  // with headers the precache requests didn't have, which would otherwise miss the cache.
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
