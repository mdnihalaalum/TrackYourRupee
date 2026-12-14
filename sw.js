/**
 * TrackYourRupee Service Worker (tyr-v11)
 * - Core app shell (HTML/CSS/JS/Manifest): Network-first with offline cache fallback.
 * - Icons (./icons/*): Cache-first with background refresh.
 * - Audio (.mp3) & HTTP Range (206) requests: Never intercepted so native playback works reliably.
 */
const CACHE_NAME = 'tyr-v11';

const CORE_SHELL_ASSETS = [
  './',
  './index.html',
  './style.css?v=11',
  './app.js?v=11',
  './manifest.json'
];

const OPTIONAL_ICON_ASSETS = [
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

const CORE_PATHS = new Set([
  '/',
  '/index.html',
  '/style.css',
  '/app.js',
  '/manifest.json'
]);

const ICON_PATHS = new Set([
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png'
]);

function normalizeCacheKey(urlOrPath) {
  const parsed = new URL(urlOrPath, self.location.origin);
  return parsed.pathname.endsWith('/') ? '/' : parsed.pathname;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(
        CORE_SHELL_ASSETS.map(async (url) => {
          const response = await fetch(new Request(url, { cache: 'reload' }));
          if (response && response.status === 200) {
            await cache.put(normalizeCacheKey(url), response);
          }
        })
      );
      await Promise.allSettled(
        OPTIONAL_ICON_ASSETS.map(async (url) => {
          const response = await fetch(new Request(url, { cache: 'reload' }));
          if (response && response.status === 200) {
            await cache.put(normalizeCacheKey(url), response);
          }
        })
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

function isCacheableFullResponse(response) {
  return Boolean(response && response.status === 200 && response.type === 'basic');
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) {
    return;
  }

  if (
    request.headers.has('range') ||
    request.destination === 'audio' ||
    url.pathname.toLowerCase().endsWith('.mp3')
  ) {
    return;
  }

  const normalizedPath = url.pathname.endsWith('/') ? '/' : url.pathname;
  const isCore = CORE_PATHS.has(normalizedPath);
  const isIcon = ICON_PATHS.has(normalizedPath);

  if (!isCore && !isIcon) {
    return;
  }

  if (isCore || request.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        fetch(request)
          .then((response) => {
            if (isCacheableFullResponse(response)) {
              cache.put(normalizedPath, response.clone());
            }
            return response;
          })
          .catch(() =>
            cache.match(normalizedPath).then(
              (cached) => cached || cache.match('/index.html') || cache.match('./index.html')
            )
          )
      )
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(normalizedPath).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (isCacheableFullResponse(response)) {
              cache.put(normalizedPath, response.clone());
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    )
  );
});
