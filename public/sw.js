const CACHE_PREFIX = 'loftlife-pwa-';
const CACHE_NAME = CACHE_PREFIX + 'v4';
const APP_SHELL = ['/', '/manifest.webmanifest', '/icons/loftlife-192.svg', '/icons/loftlife-512.svg', '/icons/loftlife-192.png', '/icons/loftlife-512.png', '/icons/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  // Do not skipWaiting here: activating mid-session would mix old page code
  // with a new worker. The client offers "Reload to update" instead.
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// The update handoff from src/pwa.ts applyUpdate().
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // API, realtime and streamed catalog assets always hit the network: the game
  // is server-authoritative and must never look offline-playable.
  if (url.pathname.startsWith('/api/') || url.pathname === '/api' || url.pathname.startsWith('/ws')) return;
  if (url.pathname.startsWith('/models/') || url.pathname.startsWith('/catalog-previews/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || (await caches.match('/')) || Response.error())
    );
    return;
  }

  if (url.pathname.startsWith('/assets/') || /\.(?:js|css|woff2?|png|jpe?g|webp|svg|ico)$/.test(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || Response.error())
    );
  }
});
