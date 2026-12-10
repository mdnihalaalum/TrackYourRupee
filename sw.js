/**
 * TrackYourRupee Service Worker (v5.0.1 — Network-First Core, Audio/Range Passthrough)
 * - Core app shell (HTML/CSS/JS/Manifest): Network-first with offline cache fallback.
 * - Icons: Cache-first with background refresh (all ./icons/* paths unchanged).
 * - Audio (.mp3) & HTTP Range requests: Never intercepted so 206 Partial Content playback works natively.
 */
const CACHE_NAME = 'trackyourrupee-shell-v5-0-1';

const CORE_SHELL_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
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

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(
        CORE_SHELL_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' }))
        )
      );
      await Promise.allSettled(
        OPTIONAL_ICON_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
        )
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

  // Never intercept Google OAuth, Google Drive API, or external font requests
  if (url.origin !== self.location.origin) {
    return;
  }

  // Never intercept .mp3 audio files or HTTP Range (206 Partial Content) requests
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

  // Network-first for core documents/scripts/styles to prevent HTML/JS version skew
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

  // Cache-first with background refresh for app icons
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