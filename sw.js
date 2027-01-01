/**
 * TrackYourRupee Service Worker (tyr-v12)
 * - Core app shell (HTML/CSS/JS/Manifest): Network-first with offline cache fallback.
 * - Icons (./icons/*): Cache-first with background refresh.
 * - Audio (.mp3) & HTTP Range (206) requests: Never intercepted so native playback works reliably.
 * - Web Share Target (POST /share-target): Validates MIME/size, stores payload in IndexedDB,
 *   and responds with a 303 redirect to /?shared=1.
 */
const CACHE_NAME = 'tyr-v12';
const SHARE_DB_NAME = 'tyr-share-target-db';
const SHARE_STORE_NAME = 'pending';
const SHARE_RECORD_KEY = 'latest';
const MAX_SHARE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_SHARE_TEXT_LEN = 2000;

const CORE_SHELL_ASSETS = [
  './',
  './index.html',
  './style.css?v=12',
  './app.js?v=12',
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

function isCacheableFullResponse(response) {
  return Boolean(response && response.status === 200 && response.type === 'basic');
}

function isAllowedImageMime(mimeType) {
  if (typeof mimeType !== 'string') return false;
  const norm = mimeType.trim().toLowerCase();
  if (!norm.startsWith('image/')) return false;
  if (norm.includes('svg')) return false;
  return true;
}

function sanitizeShareField(val) {
  if (typeof val !== 'string') return '';
  return val.slice(0, MAX_SHARE_TEXT_LEN);
}

function openShareDb() {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(SHARE_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SHARE_STORE_NAME)) {
          db.createObjectStore(SHARE_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IDB open failed'));
    } catch (err) {
      reject(err);
    }
  });
}

async function savePendingSharePayload(payload) {
  const db = await openShareDb();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(SHARE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(SHARE_STORE_NAME);
      store.put(payload, SHARE_RECORD_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('IDB write failed'));
      };
    } catch (err) {
      db.close();
      reject(err);
    }
  });
}

async function handleShareTarget(request) {
  const payload = {
    title: '',
    text: '',
    url: '',
    fileBlob: null,
    fileName: '',
    fileType: '',
    fileSize: 0,
    fileRejectedReason: '',
    receivedAt: Date.now()
  };

  try {
    const formData = await request.formData();
    payload.title = sanitizeShareField(formData.get('title'));
    payload.text = sanitizeShareField(formData.get('text'));
    payload.url = sanitizeShareField(formData.get('url'));

    const allFiles = typeof formData.getAll === 'function' ? formData.getAll('receipt') : [formData.get('receipt')];
    const candidate = allFiles.find((item) => item && typeof item === 'object' && typeof item.arrayBuffer === 'function') || null;
    if (candidate && typeof candidate === 'object' && typeof candidate.arrayBuffer === 'function') {
      const size = Number(candidate.size) || 0;
      const mime = typeof candidate.type === 'string' ? candidate.type.trim().toLowerCase() : '';
      const name = typeof candidate.name === 'string' ? candidate.name.slice(0, 120) : 'receipt';

      if (size > MAX_SHARE_FILE_BYTES) {
        payload.fileRejectedReason = 'size';
      } else if (size > 0 && !isAllowedImageMime(mime)) {
        payload.fileRejectedReason = 'type';
      } else if (size > 0) {
        const buf = await candidate.arrayBuffer();
        payload.fileBlob = new Blob([buf], { type: mime });
        payload.fileName = name;
        payload.fileType = mime;
        payload.fileSize = size;
      }
    }

    await savePendingSharePayload(payload);
  } catch {
    // Redirect cleanly even if formData parsing or IndexedDB storage fails
  }

  return Response.redirect('/?shared=1', 303);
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

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Strict same-origin guard
  if (url.origin !== self.location.origin) {
    return;
  }

  // Web Share Target endpoint — strictly restricted to POST
  if (url.pathname === '/share-target') {
    if (request.method !== 'POST') {
      event.respondWith(
        new Response('Method Not Allowed', {
          status: 405,
          headers: { Allow: 'POST', 'Content-Type': 'text/plain; charset=utf-8' }
        })
      );
      return;
    }
    event.respondWith(handleShareTarget(request));
    return;
  }

  if (request.method !== 'GET') return;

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
