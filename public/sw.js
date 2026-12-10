/* NovaTech service worker: offline support without any library.
 *  - App pages (navigations): network first, fall back to the cached app shell when offline.
 *  - Built files (/assets/*, hashed names): cache first (they never change).
 *  - Product API + product images (dummyjson): network first, fall back to the last copy.
 *  - Everything else (checkout data lives in localStorage anyway) is left to the browser.
 * Bump VERSION to drop old caches. Works under any base path because every URL is built from the SW scope. */
const VERSION = 'novatech-v1';
const SHELL = `${VERSION}-shell`;
const RUNTIME = `${VERSION}-runtime`;
const MAX_RUNTIME_ENTRIES = 120;
const scope = self.registration.scope; // e.g. https://site.com/NovaTech/
const url = (path) => new URL(path, scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL)
      .then((cache) => cache.addAll([scope, url('favicon.svg'), url('placeholder.svg'), url('manifest.webmanifest')]))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > max) await Promise.all(keys.slice(0, keys.length - max).map((k) => cache.delete(k)));
}

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok || response.type === 'opaque') {
      cache.put(request, response.clone());
      if (cacheName === RUNTIME) trim(RUNTIME, MAX_RUNTIME_ENTRIES);
    }
    return response;
  } catch (err) {
    const cached = (await cache.match(request)) || (fallbackUrl && (await caches.match(fallbackUrl)));
    if (cached) return cached;
    throw err;
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) (await caches.open(RUNTIME)).put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const u = new URL(request.url);

  if (request.mode === 'navigate' && u.origin === self.location.origin) {
    event.respondWith(networkFirst(request, SHELL, scope)); // single-page app: any route falls back to the shell
  } else if (u.origin === self.location.origin && u.pathname.startsWith(new URL('assets/', scope).pathname)) {
    event.respondWith(cacheFirst(request));
  } else if (/(^|\.)dummyjson\.com$/.test(u.hostname)) {
    event.respondWith(networkFirst(request, RUNTIME));
  }
});
