/**
 * TrackYourRupee Service Worker (tyr-v12.9.2)
 * - Static shell assets (HTML/CSS/JS/Manifest/Icons): Cache-first with background refresh for fast cold load.
 * - Non-blocking install & activate: Resilient pre-cache and safe cleanup without blocking startup.
 * - Audio (.mp3) & HTTP Range (206) requests: Never intercepted so native playback works reliably.
 * - Web Share Target (POST /share-target): Validates same-origin, JPEG/PNG/WebP magic bytes &
 *   size (<= 10 MB), strictly awaits IndexedDB write BEFORE returning 303 to /?shared=1,
 *   and NEVER serves or saves /share-target or /?shared=1 in tyr-v12.9.2 caches.
 */
const CACHE_NAME = 'tyr-v12.9.2.1';
const SHARE_DB_NAME = 'tyr-share-target-db';
const SHARE_STORE_NAME = 'pending';
const SHARE_RECORD_KEY = 'latest';
const MAX_SHARE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_SHARE_TEXT_LEN = 2000;

const CORE_SHELL_ASSETS = [
  './',
  './index.html',
  './style.css?v=12.9.2',
  './app.js?v=12.9.2',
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

function detectRasterImageMime(arrayBuffer, declaredMime, fileName) {
  const bytes = new Uint8Array(arrayBuffer.slice(0, 12));
  // JPEG magic: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG magic: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP magic: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  const norm = typeof declaredMime === 'string' ? declaredMime.trim().toLowerCase() : '';
  if (norm === 'image/jpg') return 'image/jpeg';
  if (norm.startsWith('image/') && !norm.includes('svg')) {
    return norm;
  }
  const lowerName = typeof fileName === 'string' ? fileName.toLowerCase() : '';
  if (!norm || norm === 'application/octet-stream') {
    if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
    if (lowerName.endsWith('.png')) return 'image/png';
    if (lowerName.endsWith('.webp')) return 'image/webp';
  }
  return '';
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
      tx.onabort = () => {
        db.close();
        reject(tx.error || new Error('IDB write aborted'));
      };
    } catch (err) {
      db.close();
      reject(err);
    }
  });
}

function pickReceiptFileFromFormData(formData) {
  const namedFiles =
    typeof formData.getAll === 'function' ? formData.getAll('receipt') : [formData.get('receipt')];
  const namedCandidate = namedFiles.find(
    (item) => item && typeof item === 'object' && typeof item.arrayBuffer === 'function'
  );
  if (namedCandidate) return namedCandidate;

  if (typeof formData.values === 'function') {
    for (const val of formData.values()) {
      if (val && typeof val === 'object' && typeof val.arrayBuffer === 'function') {
        const mime = typeof val.type === 'string' ? val.type.toLowerCase() : '';
        const name = typeof val.name === 'string' ? val.name.toLowerCase() : '';
        if (mime.startsWith('image/') || /\.(jpe?g|png|webp)$/.test(name)) {
          return val;
        }
      }
    }
  }
  return null;
}

async function handleShareTarget(request) {
  const payload = {
    title: '',
    text: '',
    url: '',
    fileBuffer: null,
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

    const candidate = pickReceiptFileFromFormData(formData);

    if (candidate) {
      const size = Number(candidate.size) || 0;
      const declaredMime = typeof candidate.type === 'string' ? candidate.type.trim().toLowerCase() : '';
      const name = typeof candidate.name === 'string' ? candidate.name.slice(0, 120) : 'receipt.jpg';

      if (size > MAX_SHARE_FILE_BYTES) {
        payload.fileRejectedReason = 'size';
      } else if (size > 0) {
        const buf = await candidate.arrayBuffer();
        const verifiedMime = detectRasterImageMime(buf, declaredMime, name);
        if (!verifiedMime) {
          payload.fileRejectedReason = 'type';
        } else {
          payload.fileBuffer = buf;
          payload.fileBlob = new Blob([buf], { type: verifiedMime });
          payload.fileName = name;
          payload.fileType = verifiedMime;
          payload.fileSize = buf.byteLength || size;
        }
      }
    }

    // Strictly await IndexedDB write BEFORE returning 303 redirect
    await savePendingSharePayload(payload);
  } catch {
    // Redirect cleanly to app shell even if formData or IndexedDB fails
  }

  return Response.redirect('/?shared=1', 303);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await Promise.allSettled(
          [...CORE_SHELL_ASSETS, ...OPTIONAL_ICON_ASSETS].map(async (url) => {
            try {
              const response = await fetch(new Request(url, { cache: 'reload' }));
              if (isCacheableFullResponse(response)) {
                await cache.put(normalizeCacheKey(url), response);
              }
            } catch {
              /* non-blocking: skip failed asset during install */
            }
          })
        );
      })
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.allSettled([
      self.clients.claim(),
      caches.keys().then((keys) =>
        Promise.allSettled(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
    ])
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Strict same-origin guard
  if (url.origin !== self.location.origin) {
    return;
  }

  // Web Share Target endpoint — strictly POST, NEVER touches Cache Storage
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

  // Never intercept audio or HTTP Range requests
  if (
    request.headers.has('range') ||
    request.destination === 'audio' ||
    url.pathname.toLowerCase().endsWith('.mp3')
  ) {
    return;
  }

  const normalizedPath = url.pathname.endsWith('/') ? '/' : url.pathname;
  const isSharedNav = url.searchParams.has('shared');

  // Never serve ?shared=1 from or save ?shared=1 into tyr-v12.9.2 cache;
  // fetch fresh app shell when online, falling back to cached /index.html only when offline.
  if (isSharedNav) {
    event.respondWith(
      fetch(new Request('/index.html', { cache: 'no-store' })).catch(() =>
        caches.open(CACHE_NAME).then((cache) =>
          cache.match('/index.html').then((cached) => cached || cache.match('/'))
        )
      )
    );
    return;
  }

  const isCore = CORE_PATHS.has(normalizedPath);
  const isIcon = ICON_PATHS.has(normalizedPath);

  if (!isCore && !isIcon) {
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(normalizedPath).then((cached) => {
        const networkRefresh = fetch(request)
          .then((response) => {
            if (isCacheableFullResponse(response)) {
              cache.put(normalizedPath, response.clone());
            }
            return response;
          })
          .catch(() => cached || (request.mode === 'navigate' ? cache.match('/index.html') : undefined));

        if (cached) {
          event.waitUntil(networkRefresh.catch(() => {}));
          return cached;
        }
        return networkRefresh;
      })
    )
  );
});
