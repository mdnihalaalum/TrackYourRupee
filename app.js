/**
 * ============================================================================
 * TRACKYOURRUPEE v12.5 — HARDENED CLIENT ENGINE & DAILY SPEND LOG
 * ============================================================================
 * - Zero raw innerHTML on user data (safe DOM builder + SVG namespace helper)
 * - Zero runtime .style assignments (100% CSP style-src 'self' compliant)
 * - Exact local .mp3 sound cues (sounds/added.mp3, deducted.mp3, orange.mp3, red.mp3)
 * - Automatic 12-hour local time & epoch timestamp capture + History time editing
 * - Strict numeric, date (2000-2099), control/bidi text validation & import caps
 * - Serialized write queue + shortcut-order & rollback-safe Google Drive sync
 * - Quick Rupee Bumps (+10, +20, +50, +100, Clear) + Live Safe-Spend Preview
 * - Collapsible 3x2 mobile category picker & synced mobile header quick controls
 * - Cold-launch / resume Home reset (pageshow + >8s visibilitychange) & 1-tap Shortcut Add Now
 * - 100% backward-compatible localStorage keys, v4 schema & ./icons/* paths
 */
'use strict';

/* ============================================================================
   1. CONFIGURATION & DECLARATIVE DOMAIN CONSTANTS
   ============================================================================ */
const APP_META = Object.freeze({
  created: '2026-11-07',
  updated: '2027-01-02T11:27',
  version: 'tyr-v12.9.3'
});

const AppConfig = Object.freeze({
  SCHEMA_VERSION: 4,
  DRIVE_SCOPE: 'https://www.googleapis.com/auth/drive.file',
  DRIVE_FILE_NAME: 'expense.json',
  FUN_EDITION_URL: 'https://trackyourrupeef.vercel.app',
  MIN_AMOUNT: 0.01,
  MAX_AMOUNT: 100000000,
  MIN_YEAR: 2000,
  MAX_YEAR: 2099,
  MAX_TOMBSTONES: 2000,
  TOMBSTONE_TTL_MS: 90 * 24 * 60 * 60 * 1000,
  PRE_RESTORE_TTL_MS: 24 * 60 * 60 * 1000,
  MAX_FUTURE_SKEW_MS: 24 * 60 * 60 * 1000,
  MAX_IMPORT_BYTES: 2 * 1024 * 1024,
  MAX_IMPORT_EXPENSES: 10000,
  MAX_IMPORT_SHORTCUTS: 200,
  MAX_IMPORT_RECURRING: 100,
  MAX_IMPORT_BUDGETS: 240,
  RENDER_BATCH_SIZE: 150,
  RESUME_HOME_THRESHOLD_MS: 8000,
  ISO_DATE_RE: /^\d{4}-\d{2}-\d{2}$/,
  ISO_MONTH_RE: /^\d{4}-\d{2}$/,
  STRICT_NUM_RE: /^\d+(?:\.\d{1,2})?$/,
  CONTROL_BIDI_RE: /[\u0000-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g,
  DRIVE_TEST_MODE_GUARD: false,
  DEFAULT_CLIENT_ID: '381251059137-hkv6bjlmcjg0i32qqblt0h0dubemdgap.apps.googleusercontent.com'
});

const CATEGORIES = Object.freeze([
  { value: 'Food', label: 'Food', shortLabel: 'Food', cls: 'cat-food' },
  { value: 'Travel', label: 'Travel', shortLabel: 'Travel', cls: 'cat-travel' },
  { value: 'Room/Hostel', label: 'Room / Hostel', shortLabel: 'Room', cls: 'cat-room' },
  { value: 'Study', label: 'Study', shortLabel: 'Study', cls: 'cat-study' },
  { value: 'Shopping', label: 'Shopping', shortLabel: 'Shopping', cls: 'cat-shopping' },
  { value: 'Other', label: 'Other', shortLabel: 'Other', cls: 'cat-other' }
]);

const VALID_CATEGORIES = new Set(CATEGORIES.map((c) => c.value));
const VALID_MODES = new Set(['Cash', 'UPI Lite', 'Bank Account', 'UPI Bank']);
const CATEGORY_CLASS = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.cls]));
const CATEGORY_META = Object.fromEntries(CATEGORIES.map((c) => [c.value, c]));

const MODE_META = Object.freeze({
  Cash: { cls: 'badge-cash', label: 'Cash' },
  'UPI Lite': { cls: 'badge-lite', label: 'UPI • Lite' },
  'Bank Account': { cls: 'badge-bank', label: 'UPI • Bank' },
  'UPI Bank': { cls: 'badge-bank', label: 'UPI • Bank' }
});

/* Safe SVG Node Descriptors (Zero innerHTML, Zero Emojis) */
const SVG_NS = 'http://www.w3.org/2000/svg';
const SVG_DEFS = Object.freeze({
  bolt: [{ t: 'polygon', points: '13 2 3 14 12 14 11 22 21 10 12 10 13 2' }],
  repeat: [
    { t: 'polyline', points: '17 1 21 5 17 9' },
    { t: 'path', d: 'M3 11V9a4 4 0 0 1 4-4h14' },
    { t: 'polyline', points: '7 23 3 19 7 15' },
    { t: 'path', d: 'M21 13v2a4 4 0 0 1-4 4H3' }
  ],
  gridCaps: [
    { t: 'rect', x: '3', y: '3', width: '7', height: '7', rx: '1.5' },
    { t: 'rect', x: '14', y: '3', width: '7', height: '7', rx: '1.5' },
    { t: 'rect', x: '3', y: '14', width: '7', height: '7', rx: '1.5' },
    { t: 'path', d: 'M14 17.5h7M17.5 14v7' }
  ],
  volumeOn: [
    { t: 'polygon', points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' },
    { t: 'path', d: 'M15.54 8.46a5 5 0 0 1 0 7.07' },
    { t: 'path', d: 'M19.07 4.93a10 10 0 0 1 0 14.14' }
  ],
  volumeOff: [
    { t: 'polygon', points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' },
    { t: 'line', x1: '23', y1: '9', x2: '17', y2: '15' },
    { t: 'line', x1: '17', y1: '9', x2: '23', y2: '15' }
  ],
  download: [
    { t: 'path', d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' },
    { t: 'polyline', points: '7 10 12 15 17 10' },
    { t: 'line', x1: '12', y1: '15', x2: '12', y2: '3' }
  ],
  cloud: [
    { t: 'path', d: 'M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z' }
  ],
  moon: [
    { t: 'path', d: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z' }
  ],
  sun: [
    { t: 'circle', cx: '12', cy: '12', r: '4.5' },
    { t: 'path', d: 'M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41' }
  ],
  spark: [
    { t: 'polygon', points: '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2' }
  ],
  info: [
    { t: 'circle', cx: '12', cy: '12', r: '9.5' },
    { t: 'path', d: 'M12 11v5' },
    { t: 'circle', cx: '12', cy: '8', r: '0.8', fill: 'currentColor', stroke: 'none' }
  ],
  edit: [
    { t: 'path', d: 'M12 20h9' },
    { t: 'path', d: 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z' }
  ],
  close: [{ t: 'path', d: 'M18 6 6 18M6 6l12 12' }],
  sliders: [
    { t: 'line', x1: '4', y1: '6', x2: '20', y2: '6' },
    { t: 'circle', cx: '9', cy: '6', r: '2' },
    { t: 'line', x1: '4', y1: '12', x2: '20', y2: '12' },
    { t: 'circle', cx: '15', cy: '12', r: '2' },
    { t: 'line', x1: '4', y1: '18', x2: '20', y2: '18' },
    { t: 'circle', cx: '10', cy: '18', r: '2' }
  ],
  arrowUp: [{ t: 'polyline', points: '18 15 12 9 6 15' }],
  arrowDown: [{ t: 'polyline', points: '6 9 12 15 18 9' }],
  chevron: [{ t: 'path', d: 'm9 6 6 6-6 6' }]
});

/* ============================================================================
   2. SAFE DOM HELPERS (STRUCTURAL XSS ELIMINATION & ZERO INLINE STYLES)
   ============================================================================ */
function clearEl(el) {
  if (!el) return;
  while (el.firstChild) el.removeChild(el.firstChild);
}

function createEl(tag, opts = {}, children = []) {
  const el = document.createElement(tag);
  if (opts.cls) el.className = opts.cls;
  if (opts.text !== undefined && opts.text !== null) el.textContent = String(opts.text);
  if (opts.type) el.type = opts.type;
  if (opts.value !== undefined) el.value = String(opts.value);
  if (opts.disabled) el.disabled = true;
  if (opts.checked) el.checked = true;
  if (opts.attrs) {
    Object.entries(opts.attrs).forEach(([k, v]) => {
      if (v !== undefined && v !== null) el.setAttribute(k, String(v));
    });
  }
  if (opts.dataset) {
    Object.entries(opts.dataset).forEach(([k, v]) => {
      if (v !== undefined && v !== null) el.dataset[k] = String(v);
    });
  }
  const list = Array.isArray(children) ? children : [children];
  list.forEach((child) => {
    if (child === null || child === undefined || child === false) return;
    if (typeof child === 'string' || typeof child === 'number') {
      el.appendChild(document.createTextNode(String(child)));
    } else {
      el.appendChild(child);
    }
  });
  return el;
}

function appendSvgShapes(svgEl, name) {
  const shapes = SVG_DEFS[name] || [];
  shapes.forEach((def) => {
    const node = document.createElementNS(SVG_NS, def.t);
    Object.entries(def).forEach(([k, v]) => {
      if (k !== 't') node.setAttribute(k, v);
    });
    svgEl.appendChild(node);
  });
}

function createSvg(name, cls = 'ui-svg') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  if (cls) svg.setAttribute('class', cls);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  appendSvgShapes(svg, name);
  return svg;
}

function setSvgIcon(svgEl, name) {
  if (!svgEl) return;
  clearEl(svgEl);
  appendSvgShapes(svgEl, name);
}

function onEl(el, eventName, handler, options) {
  if (el && typeof el.addEventListener === 'function') {
    el.addEventListener(eventName, handler, options);
  }
}

/* Single-tap keypad-safe action binder (acts on click, 350ms per-action lock) */
const _singleTapActionLocks = new Map();

function bindSingleTapAction(el, actionKey, handler, lockMs = 350) {
  if (!el || typeof el.addEventListener !== 'function' || typeof handler !== 'function') return;
  // Keeps the keyboard open until the tap completes, so the button does not move under the finger
  el.addEventListener('pointerdown', (e) => {
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  el.addEventListener('click', (e) => {
    if (el.disabled) return;
    e.preventDefault();
    const now = Date.now();
    const last = _singleTapActionLocks.get(actionKey) || 0;
    if (now - last < lockMs) return;
    _singleTapActionLocks.set(actionKey, now);
    const active = document.activeElement;
    if (
      active &&
      active !== el &&
      (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') &&
      typeof active.blur === 'function'
    ) {
      active.blur();
    }
    handler(e);
  });
}

/* ============================================================================
   3. INTEGER PAISE MATH, STRICT VALIDATION & TEXT SANITIZATION
   ============================================================================ */
function toPaise(rupees) {
  const num = Number(rupees);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

function fromPaise(paise) {
  return Math.round(Number(paise) || 0) / 100;
}

function roundMoney(rupees) {
  return fromPaise(toPaise(rupees));
}

function getTxLentPaise(tx) {
  if (!tx || !tx.isLent) return 0;
  const totalP = toPaise(tx.amount);
  if (totalP <= 0) return 0;
  const rawLent = tx.lentAmount !== undefined && tx.lentAmount !== null ? tx.lentAmount : tx.amount;
  const lentP = toPaise(rawLent);
  if (lentP <= 0) return 0;
  return Math.min(totalP, lentP);
}

function getTxPersonalPaise(tx) {
  if (!tx) return 0;
  return Math.max(0, toPaise(tx.amount) - getTxLentPaise(tx));
}

function getTxWalletPaise(tx) {
  if (!tx) return 0;
  const totalP = toPaise(tx.amount);
  if (tx.isLent && tx.settled) {
    return Math.max(0, totalP - getTxLentPaise(tx));
  }
  return totalP;
}

function getPendingLentSummary(data = appData) {
  let totalPaise = 0;
  let count = 0;
  for (const tx of (data && data.expenses) || []) {
    if (tx && tx.isLent && !tx.settled) {
      const lp = getTxLentPaise(tx);
      if (lp > 0) {
        totalPaise += lp;
        count++;
      }
    }
  }
  return { totalPaise, total: fromPaise(totalPaise), count };
}

function getLocalDateISOByOffset(daysAgo = 0) {
  const now = new Date();
  const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isValidAmount(val) {
  return (
    typeof val === 'number' &&
    Number.isFinite(val) &&
    val >= AppConfig.MIN_AMOUNT &&
    val <= AppConfig.MAX_AMOUNT
  );
}

function isValidBudgetAmount(val) {
  return (
    typeof val === 'number' &&
    Number.isFinite(val) &&
    val >= 0 &&
    val <= AppConfig.MAX_AMOUNT
  );
}

function parseStrictAmount(raw) {
  const str = String(raw ?? '').trim();
  if (!str || !AppConfig.STRICT_NUM_RE.test(str)) return null;
  const num = roundMoney(Number(str));
  return isValidAmount(num) ? num : null;
}

function parseStrictNonNegativeAmount(raw) {
  const str = String(raw ?? '').trim();
  if (!str) return 0;
  if (!AppConfig.STRICT_NUM_RE.test(str)) return null;
  const num = roundMoney(Number(str));
  return isValidBudgetAmount(num) ? num : null;
}

function sanitizeText(raw, maxLen = 60) {
  return String(raw ?? '')
    .replace(AppConfig.CONTROL_BIDI_RE, '')
    .trim()
    .slice(0, maxLen);
}

function clampTimestamp(rawTs, fallbackTs = Date.now()) {
  const num = Number(rawTs);
  if (!Number.isFinite(num) || num <= 0) return fallbackTs;
  const maxAllowed = Date.now() + AppConfig.MAX_FUTURE_SKEW_MS;
  return Math.min(Math.floor(num), maxAllowed);
}

function isValidIsoDate(str) {
  if (typeof str !== 'string' || !AppConfig.ISO_DATE_RE.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  if (y < AppConfig.MIN_YEAR || y > AppConfig.MAX_YEAR) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function isValidIsoMonth(str) {
  if (typeof str !== 'string' || !AppConfig.ISO_MONTH_RE.test(str)) return false;
  const [y, m] = str.split('-').map(Number);
  return y >= AppConfig.MIN_YEAR && y <= AppConfig.MAX_YEAR && m >= 1 && m <= 12;
}

const TIME_12H_RE = /^(0?[1-9]|1[0-2]):([0-5][0-9])\s*(AM|PM)$/i;
const TIME_24H_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function formatTime12Hour(dateObj = new Date()) {
  const dt = dateObj instanceof Date && !Number.isNaN(dateObj.getTime()) ? dateObj : new Date();
  let hours = dt.getHours();
  const minutes = String(dt.getMinutes()).padStart(2, '0');
  const suffix = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  return `${String(hours).padStart(2, '0')}:${minutes} ${suffix}`;
}

function normalizeTime12Hour(rawTime) {
  if (typeof rawTime !== 'string') return '';
  const trimmed = rawTime.trim();
  if (!trimmed) return '';
  const m12 = trimmed.match(TIME_12H_RE);
  if (m12) {
    const hh = String(Number(m12[1])).padStart(2, '0');
    return `${hh}:${m12[2]} ${m12[3].toUpperCase()}`;
  }
  const m24 = trimmed.match(TIME_24H_RE);
  if (m24) {
    return time24To12Hour(`${m24[1]}:${m24[2]}`);
  }
  return '';
}

function time12To24Hour(raw12) {
  const norm = normalizeTime12Hour(raw12);
  if (!norm) return '';
  const m = norm.match(TIME_12H_RE);
  if (!m) return '';
  let hours = Number(m[1]);
  const minutes = m[2];
  const period = m[3].toUpperCase();
  if (period === 'AM') {
    if (hours === 12) hours = 0;
  } else if (hours !== 12) {
    hours += 12;
  }
  return `${String(hours).padStart(2, '0')}:${minutes}`;
}

function time24To12Hour(raw24) {
  if (typeof raw24 !== 'string') return '';
  const m = raw24.trim().match(TIME_24H_RE);
  if (!m) return '';
  let hours = Number(m[1]);
  const minutes = m[2];
  const period = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  return `${String(hours).padStart(2, '0')}:${minutes} ${period}`;
}

function buildEpochFromDateAndTime(isoDate, rawTime12, fallbackEpoch = null) {
  if (!isValidIsoDate(isoDate)) {
    return typeof fallbackEpoch === 'number' && Number.isFinite(fallbackEpoch) ? fallbackEpoch : 0;
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  const time24 = time12To24Hour(rawTime12);
  if (time24) {
    const [hh, mm] = time24.split(':').map(Number);
    return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
  }
  if (typeof fallbackEpoch === 'number' && Number.isFinite(fallbackEpoch) && fallbackEpoch > 0) {
    return fallbackEpoch;
  }
  return new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
}

function getTxSortTimestamp(tx) {
  if (!tx || typeof tx !== 'object') return 0;
  const rawTs = Number(tx.timestamp) || 0;
  if (Number.isFinite(rawTs) && rawTs > 0) {
    return rawTs;
  }
  if (tx.time) {
    const derived = buildEpochFromDateAndTime(tx.date, tx.time, 0);
    if (derived > 0) return derived;
  }
  return 0;
}

function compareTransactionsDesc(a, b) {
  const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
  if (dateCmp !== 0) return dateCmp;
  const tsA = getTxSortTimestamp(a);
  const tsB = getTxSortTimestamp(b);
  if (tsB !== tsA) return tsB - tsA;
  return (normalizeId(b.id) || 0) - (normalizeId(a.id) || 0);
}

/* ============================================================================
   4. GLOBAL ERROR BOUNDARY, DIAGNOSTICS & DOUBLE-TAP RATE LIMITERS
   ============================================================================ */
const Diagnostics = {
  lastError: 'None',
  lastSavedAt: null,
  swStatus: 'Checking...',
  selfTestStatus: 'Pending',

  recordError(context, err) {
    const msg = err && err.message ? err.message : String(err);
    this.lastError = `${context}: ${msg}`.slice(0, 120);
    console.error(`[TrackYourRupee:${context}]`, err);
  },

  getStorageSummary() {
    try {
      const raw = localStorage.getItem(StorageService.STORAGE_KEY) || '';
      const kb = (new Blob([raw]).size / 1024).toFixed(1);
      return `${kb} KB used (${appData.expenses.length} entries)`;
    } catch {
      return 'Unavailable';
    }
  }
};

window.addEventListener('error', (event) => {
  Diagnostics.recordError('Runtime', event.error || event.message);
});

window.addEventListener('unhandledrejection', (event) => {
  Diagnostics.recordError('Async', event.reason);
});

function createRateLimiter(minIntervalMs) {
  let lastRun = 0;
  return function allow() {
    const now = Date.now();
    if (now - lastRun < minIntervalMs) return false;
    lastRun = now;
    return true;
  };
}

const canPerformMutation = createRateLimiter(350);
const canTriggerSync = createRateLimiter(2000);

/* ============================================================================
   5. SOUND SERVICE (Exact 4 Local .mp3 Files — Default ON — Clean Promise Catch)
   ============================================================================ */
const SoundService = {
  SOUND_KEY: 'expenseflow_sound_enabled',
  FILES: Object.freeze({
    added: 'sounds/added.mp3',
    deducted: 'sounds/deducted.mp3',
    orange: 'sounds/orange.mp3',
    red: 'sounds/red.mp3'
  }),
  preloaded: {},

  isEnabled() {
    try {
      const stored = localStorage.getItem(this.SOUND_KEY);
      return stored === null ? true : stored !== 'false';
    } catch {
      return true;
    }
  },

  setEnabled(enabled) {
    safeSetItem(this.SOUND_KEY, enabled ? 'true' : 'false');
    updateSoundToggleUI();
  },

  toggle() {
    const next = !this.isEnabled();
    this.setEnabled(next);
    if (next) this.play('added');
    return next;
  },

  preload() {
    Object.entries(this.FILES).forEach(([key, src]) => {
      try {
        const audio = new Audio(src);
        audio.preload = 'auto';
        audio.volume = 0.55;
        this.preloaded[key] = audio;
      } catch {
        /* ignore if audio file unavailable */
      }
    });
  },

  play(cue) {
    if (!this.isEnabled()) return;
    const src = this.FILES[cue];
    if (!src) return;
    try {
      const player = new Audio(src);
      player.volume = 0.55;
      const playPromise = player.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
      }
    } catch {
      /* ignore playback errors */
    }
  }
};

/* ============================================================================
   6. SAFE STORAGE PRIMITIVES, MONOTONIC IDS & EXPIRING TOMBSTONES
   ============================================================================ */
let storageWarningShown = false;
let _idCounter = 0;

function safeGetItem(key, fallback = null) {
  try {
    const v = localStorage.getItem(key);
    return v !== null ? v : fallback;
  } catch {
    return fallback;
  }
}

function safeSetItem(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    Diagnostics.recordError('StorageWrite', err);
    if (!storageWarningShown) {
      storageWarningShown = true;
      showAppToast('Storage full or blocked. Export JSON backup now.', null, 6500);
    }
    return false;
  }
}

function safeRemoveItem(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function normalizeId(rawId) {
  const num = Math.floor(Number(rawId));
  return Number.isFinite(num) && num > 0 ? num : null;
}

function generateNumericId() {
  _idCounter = (_idCounter + 1) % 1000;
  return Date.now() * 1000 + _idCounter;
}

function normalizeTombstones(rawList) {
  if (!Array.isArray(rawList)) return [];
  const now = Date.now();
  const cutoff = now - AppConfig.TOMBSTONE_TTL_MS;
  const map = new Map();

  for (const item of rawList) {
    let id = null;
    let ts = now;
    if (typeof item === 'number' || typeof item === 'string') {
      id = normalizeId(item);
    } else if (item && typeof item === 'object') {
      id = normalizeId(item.i ?? item.id);
      ts = clampTimestamp(item.t ?? item.ts, now);
    }
    if (!id || ts < cutoff) continue;
    const prev = map.get(id);
    if (!prev || ts > prev.ts) {
      map.set(id, { id, ts });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => a.ts - b.ts)
    .slice(-AppConfig.MAX_TOMBSTONES);
}

function recordTombstone(id) {
  const norm = normalizeId(id);
  if (!norm) return;
  const existing = normalizeTombstones(appData.deletedIds);
  const filtered = existing.filter((t) => t.id !== norm);
  const record = [
    ...(appData.expenses || []),
    ...(appData.shortcuts || []),
    ...(appData.recurring || [])
  ].find((item) => normalizeId(item.id) === norm);
  filtered.push({ id: norm, ts: Math.max(Date.now(), (record && record.updatedAt) || 0) });
  appData.deletedIds = filtered.slice(-AppConfig.MAX_TOMBSTONES);
}

/* A revived record must be stamped newer than its delete marker, or the next merge drops it again. */
function getReviveTimestamp(id) {
  const norm = normalizeId(id);
  const marker = normalizeTombstones(appData.deletedIds).find((t) => t.id === norm);
  return Math.max(Date.now(), marker ? marker.ts + 1 : 0);
}

function removeTombstonesForIds(idsToRestore) {
  const restoreSet = new Set(idsToRestore.map(normalizeId).filter(Boolean));
  if (restoreSet.size === 0) return;
  appData.deletedIds = normalizeTombstones(appData.deletedIds).filter(
    (t) => !restoreSet.has(t.id)
  );
}

/* ============================================================================
   7. STORAGE SERVICE: QUEUED SYNC, ORDER-SAFE MERGE & ROLLBACK OVERWRITE
   ============================================================================ */
const StorageService = {
  STORAGE_KEY: 'expenseflow_data_v3',
  PRE_RESTORE_KEY: 'expenseflow_pre_restore_snapshot',
  PRE_RESTORE_TS_KEY: 'expenseflow_pre_restore_ts',
  FILE_ID_KEY: 'expenseflow_drive_file_id',
  DRIVE_PREF_KEY: 'expenseflow_drive_pref',
  THEME_KEY: 'expenseflow_theme',
  WELCOME_SEEN_KEY: 'expenseflow_welcome_seen',
  BUDGET_REMINDER_KEY: 'expenseflow_budget_reminder',
  RECURRING_PROMPTED_KEY: 'expenseflow_recurring_prompted_ym',
  accessToken: null,
  tokenClient: null,
  tokenErrorCallback: null,
  driveFileId: safeGetItem('expenseflow_drive_file_id', null),
  _saveQueue: Promise.resolve(),

  emptyState() {
    return {
      budgets: {},
      budgetUpdatedAt: {},
      categoryCaps: {},
      categoryCapsUpdatedAt: 0,
      deletedIds: [],
      expenses: [],
      shortcuts: [],
      recurring: []
    };
  },

  packData(data) {
    const cleanCaps = {};
    if (data.categoryCaps && typeof data.categoryCaps === 'object') {
      Object.entries(data.categoryCaps).forEach(([cat, val]) => {
        const num = roundMoney(val);
        if (VALID_CATEGORIES.has(cat) && isValidAmount(num)) {
          cleanCaps[cat] = num;
        }
      });
    }

    const cleanBt = {};
    if (data.budgetUpdatedAt && typeof data.budgetUpdatedAt === 'object') {
      Object.entries(data.budgetUpdatedAt).forEach(([ym, ts]) => {
        if (isValidIsoMonth(ym)) {
          const validTs = clampTimestamp(ts, 0);
          if (validTs > 0) cleanBt[ym] = validTs;
        }
      });
    }

    const cleanDel = normalizeTombstones(data.deletedIds).map((t) => ({
      i: t.id,
      t: t.ts
    }));

    return JSON.stringify({
      app: 'TrackYourRupee',
      v: AppConfig.SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      b: data.budgets || {},
      bt: cleanBt,
      cc: cleanCaps,
      cct: clampTimestamp(data.categoryCapsUpdatedAt, 0),
      del: cleanDel,
      e: (data.expenses || []).map((x) => {
        const packed = {
          i: normalizeId(x.id) || generateNumericId(),
          a: roundMoney(x.amount),
          c: x.category,
          m: x.mode,
          d: x.date,
          n: sanitizeText(x.note || '', 60),
          u: clampTimestamp(x.updatedAt, Date.now())
        };
        const normTime = normalizeTime12Hour(x.time);
        if (normTime) packed.tm = normTime;
        if (typeof x.timestamp === 'number' && Number.isFinite(x.timestamp) && x.timestamp > 0) {
          packed.ts = Math.floor(x.timestamp);
        }
        if (x.isLent) {
          packed.il = 1;
          packed.la = fromPaise(getTxLentPaise(x));
          packed.lt = sanitizeText(x.lentTo || '', 40);
          packed.st = x.settled ? 1 : 0;
          packed.sa = x.settled && x.settledAt ? clampTimestamp(x.settledAt, Date.now()) : null;
        }
        return packed;
      }),
      s: (data.shortcuts || []).map((x) => ({
        i: normalizeId(x.id) || generateNumericId(),
        a: roundMoney(x.amount),
        c: x.category,
        m: x.mode,
        n: sanitizeText(x.note || '', 40),
        u: clampTimestamp(x.updatedAt, Date.now())
      })),
      r: (data.recurring || []).map((x) => ({
        i: normalizeId(x.id) || generateNumericId(),
        a: roundMoney(x.amount),
        c: x.category,
        m: x.mode,
        n: sanitizeText(x.note || '', 40),
        u: clampTimestamp(x.updatedAt, Date.now())
      }))
    });
  },

  unpackData(raw, enforceImportCaps = false) {
    const empty = this.emptyState();
    if (!raw || typeof raw !== 'object') return empty;

    const sanitizeTx = (x) => {
      if (!x || typeof x !== 'object') return null;
      const amt = roundMoney(x.a ?? x.amount);
      if (!isValidAmount(amt)) return null;
      const id = normalizeId(x.i ?? x.id) || generateNumericId();
      const rawDate = x.d ?? x.date;
      const date = isValidIsoDate(rawDate) ? rawDate : getTodayISO();
      const rawCat = x.c ?? x.category;
      const category = VALID_CATEGORIES.has(rawCat) ? rawCat : 'Other';
      const rawMode = x.m ?? x.mode;
      const mode = VALID_MODES.has(rawMode) ? rawMode : 'Cash';
      const note = sanitizeText(x.n ?? x.note ?? '', 60);
      const idFallbackTs = id > 1e14 ? Math.floor(id / 1000) : id;
      const updatedAt = clampTimestamp(
        x.u ?? x.updatedAt,
        clampTimestamp(idFallbackTs, Date.now())
      );
      const time = normalizeTime12Hour(x.tm ?? x.time ?? '');
      const rawTs = Number(x.ts ?? x.timestamp);
      const timestamp =
        Number.isFinite(rawTs) && rawTs > 0
          ? Math.floor(rawTs)
          : time
            ? buildEpochFromDateAndTime(date, time, 0)
            : null;
      const out = { id, amount: amt, category, mode, date, note, updatedAt };
      if (time) out.time = time;
      if (timestamp && timestamp > 0) out.timestamp = timestamp;
      if (Boolean(x.il ?? x.isLent)) {
        const rawLent = x.la !== undefined ? x.la : x.lentAmount;
        const parsedLent =
          rawLent !== undefined && rawLent !== null && rawLent !== ''
            ? roundMoney(rawLent)
            : amt;
        const lentAmount = isValidAmount(parsedLent) ? Math.min(amt, parsedLent) : amt;
        const lentTo = sanitizeText(x.lt ?? x.lentTo ?? '', 40);
        const settled = Boolean(x.st ?? x.settled);
        const rawSettledAt = x.sa !== undefined ? x.sa : x.settledAt;
        out.isLent = true;
        out.lentAmount = lentAmount;
        out.lentTo = lentTo;
        out.settled = settled;
        out.settledAt = settled ? clampTimestamp(rawSettledAt, updatedAt) : null;
      }
      return out;
    };

    const sanitizePreset = (x) => {
      if (!x || typeof x !== 'object') return null;
      const amt = roundMoney(x.a ?? x.amount);
      if (!isValidAmount(amt)) return null;
      const id = normalizeId(x.i ?? x.id) || generateNumericId();
      const rawCat = x.c ?? x.category;
      const category = VALID_CATEGORIES.has(rawCat) ? rawCat : 'Other';
      const rawMode = x.m ?? x.mode;
      const mode = VALID_MODES.has(rawMode) ? rawMode : 'Cash';
      const note = sanitizeText(x.n ?? x.note ?? '', 40);
      const idFallbackTs = id > 1e14 ? Math.floor(id / 1000) : id;
      const updatedAt = clampTimestamp(
        x.u ?? x.updatedAt,
        clampTimestamp(idFallbackTs, Date.now())
      );
      return { id, amount: amt, category, mode, note, updatedAt };
    };

    const rawBudgets = raw.b !== undefined ? raw.b : raw.budgets;
    const budgets = {};
    if (rawBudgets && typeof rawBudgets === 'object') {
      const entries = Object.entries(rawBudgets);
      const limited = enforceImportCaps ? entries.slice(0, AppConfig.MAX_IMPORT_BUDGETS) : entries;
      limited.forEach(([ym, val]) => {
        const num = roundMoney(val);
        if (isValidIsoMonth(ym) && isValidBudgetAmount(num)) {
          budgets[ym] = num;
        }
      });
    }

    const budgetUpdatedAt = {};
    if (raw.bt && typeof raw.bt === 'object') {
      Object.entries(raw.bt).forEach(([ym, ts]) => {
        if (isValidIsoMonth(ym)) {
          const validTs = clampTimestamp(ts, 0);
          if (validTs > 0) budgetUpdatedAt[ym] = validTs;
        }
      });
    }

    const rawCaps = raw.cc !== undefined ? raw.cc : raw.categoryCaps;
    const categoryCaps = {};
    if (rawCaps && typeof rawCaps === 'object') {
      Object.entries(rawCaps).forEach(([cat, val]) => {
        const num = roundMoney(val);
        if (VALID_CATEGORIES.has(cat) && isValidAmount(num)) {
          categoryCaps[cat] = num;
        }
      });
    }

    const rawExpenses = raw.e !== undefined ? raw.e : raw.expenses;
    const rawShortcuts = raw.s !== undefined ? raw.s : raw.shortcuts;
    const rawRecurring = raw.r !== undefined ? raw.r : raw.recurring;

    const expSlice = Array.isArray(rawExpenses)
      ? enforceImportCaps
        ? rawExpenses.slice(0, AppConfig.MAX_IMPORT_EXPENSES)
        : rawExpenses
      : [];
    const scSlice = Array.isArray(rawShortcuts)
      ? enforceImportCaps
        ? rawShortcuts.slice(0, AppConfig.MAX_IMPORT_SHORTCUTS)
        : rawShortcuts
      : [];
    const recSlice = Array.isArray(rawRecurring)
      ? enforceImportCaps
        ? rawRecurring.slice(0, AppConfig.MAX_IMPORT_RECURRING)
        : rawRecurring
      : [];

    return {
      budgets,
      budgetUpdatedAt,
      categoryCaps,
      categoryCapsUpdatedAt: clampTimestamp(raw.cct ?? raw.categoryCapsUpdatedAt, 0),
      deletedIds: normalizeTombstones(raw.del),
      expenses: expSlice.map(sanitizeTx).filter(Boolean),
      shortcuts: scSlice.map(sanitizePreset).filter(Boolean),
      recurring: recSlice.map(sanitizePreset).filter(Boolean)
    };
  },

  loadLocal() {
    try {
      const raw = safeGetItem(this.STORAGE_KEY);
      if (!raw) return this.emptyState();
      return this.unpackData(JSON.parse(raw), false);
    } catch (err) {
      Diagnostics.recordError('LoadLocal', err);
      return this.emptyState();
    }
  },

  mergeSnapshots(base, incoming, options = {}) {
    const { preferOrder = 'incoming' } = options;
    const mergedTombstones = normalizeTombstones([
      ...(base.deletedIds || []),
      ...(incoming.deletedIds || [])
    ]);
    const deletedAt = new Map(mergedTombstones.map((t) => [t.id, t.ts]));
    const revivedIds = new Set();

    const mergeList = (listA, listB) => {
      const map = new Map();
      [...(listA || []), ...(listB || [])].forEach((item) => {
        const id = normalizeId(item.id);
        if (!id) return;
        if (deletedAt.has(id)) {
          if ((item.updatedAt || 0) <= deletedAt.get(id)) return;
          revivedIds.add(id);
        }
        const normalized = { ...item, id };
        const existing = map.get(id);
        if (!existing || (normalized.updatedAt || 0) >= (existing.updatedAt || 0)) {
          map.set(id, normalized);
        }
      });
      return Array.from(map.values());
    };

    const expenses = mergeList(base.expenses, incoming.expenses).sort(compareTransactionsDesc);

    const mergedShortcutsRaw = mergeList(base.shortcuts, incoming.shortcuts);
    const primaryList = preferOrder === 'base' ? base.shortcuts || [] : incoming.shortcuts || [];
    const secondaryList = preferOrder === 'base' ? incoming.shortcuts || [] : base.shortcuts || [];
    const orderRank = new Map();
    let rank = 0;
    [...primaryList, ...secondaryList].forEach((s) => {
      const id = normalizeId(s.id);
      if (id && !orderRank.has(id)) {
        orderRank.set(id, rank++);
      }
    });
    const shortcuts = mergedShortcutsRaw.sort((a, b) => {
      const rA = orderRank.has(a.id) ? orderRank.get(a.id) : Number.MAX_SAFE_INTEGER;
      const rB = orderRank.has(b.id) ? orderRank.get(b.id) : Number.MAX_SAFE_INTEGER;
      return rA - rB;
    });

    const recurring = mergeList(base.recurring, incoming.recurring);

    const budgets = { ...(base.budgets || {}) };
    const budgetUpdatedAt = { ...(base.budgetUpdatedAt || {}) };
    const allMonths = new Set([
      ...Object.keys(base.budgets || {}),
      ...Object.keys(incoming.budgets || {}),
      ...Object.keys(incoming.budgetUpdatedAt || {})
    ]);
    allMonths.forEach((ym) => {
      const baseTs = Number(budgetUpdatedAt[ym]) || 0;
      const incTs = Number(incoming.budgetUpdatedAt && incoming.budgetUpdatedAt[ym]) || 0;
      const incHasBudget = incoming.budgets && incoming.budgets[ym] !== undefined;
      const baseHasBudget = budgets[ym] !== undefined;

      if (incTs > baseTs || (incTs === 0 && baseTs === 0 && incHasBudget && !baseHasBudget)) {
        if (incHasBudget) budgets[ym] = incoming.budgets[ym];
        else delete budgets[ym];
        if (incTs > 0) budgetUpdatedAt[ym] = incTs;
      }
    });

    const baseCapTs = Number(base.categoryCapsUpdatedAt) || 0;
    const incCapTs = Number(incoming.categoryCapsUpdatedAt) || 0;
    const categoryCaps =
      incCapTs > baseCapTs
        ? { ...(incoming.categoryCaps || {}) }
        : { ...(base.categoryCaps || {}) };
    const categoryCapsUpdatedAt = Math.max(baseCapTs, incCapTs);

    return {
      budgets,
      budgetUpdatedAt,
      categoryCaps,
      categoryCapsUpdatedAt,
      deletedIds: mergedTombstones.filter((t) => !revivedIds.has(t.id)),
      expenses,
      shortcuts,
      recurring
    };
  },

  saveLocal(data) {
    AnalyticsEngine.invalidate();
    const ok = safeSetItem(this.STORAGE_KEY, this.packData(data));
    if (ok) {
      Diagnostics.lastSavedAt = new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    }
    return ok;
  },

  createPreRestoreSafetySnapshot(snapshotData = appData) {
    safeSetItem(this.PRE_RESTORE_KEY, this.packData(snapshotData));
    safeSetItem(this.PRE_RESTORE_TS_KEY, String(Date.now()));
  },

  cleanupExpiredPreRestoreSnapshot() {
    const rawTs = Number(safeGetItem(this.PRE_RESTORE_TS_KEY, '0'));
    if (rawTs > 0 && Date.now() - rawTs > AppConfig.PRE_RESTORE_TTL_MS) {
      safeRemoveItem(this.PRE_RESTORE_KEY);
      safeRemoveItem(this.PRE_RESTORE_TS_KEY);
    }
  },

  hasPreRestoreSnapshot() {
    this.cleanupExpiredPreRestoreSnapshot();
    return Boolean(safeGetItem(this.PRE_RESTORE_KEY));
  },

  rollbackPreRestore() {
    const raw = safeGetItem(this.PRE_RESTORE_KEY);
    if (!raw) return false;
    try {
      const parsed = this.unpackData(JSON.parse(raw), false);
      appData = parsed;
      const ok = this.saveLocal(appData);
      if (ok) {
        safeRemoveItem(this.PRE_RESTORE_KEY);
        safeRemoveItem(this.PRE_RESTORE_TS_KEY);
      }
      return ok;
    } catch (err) {
      Diagnostics.recordError('Rollback', err);
      return false;
    }
  },

  isDriveOptedIn() {
    return safeGetItem(this.DRIVE_PREF_KEY) === 'enabled';
  },

  isConfigured() {
    return Boolean(AppConfig.DEFAULT_CLIENT_ID);
  },

  initTokenClient(callback, errorCallback = null) {
    if (!this.isConfigured() || typeof google === 'undefined' || !google.accounts) {
      return false;
    }
    this.tokenErrorCallback = errorCallback;
    if (!this.tokenClient) {
      this.tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: AppConfig.DEFAULT_CLIENT_ID,
        scope: AppConfig.DRIVE_SCOPE,
        callback,
        error_callback: (err) => {
          if (typeof this.tokenErrorCallback === 'function') {
            this.tokenErrorCallback(err);
          }
        }
      });
    } else {
      this.tokenClient.callback = callback;
    }
    return true;
  },

  requestToken(promptMode = 'consent') {
    return new Promise((resolve, reject) => {
      const ready = this.initTokenClient(
        (response) => {
          if (response.error) {
            reject(new Error(response.error));
            return;
          }
          this.accessToken = response.access_token;
          safeSetItem(this.DRIVE_PREF_KEY, 'enabled');
          resolve(this.accessToken);
        },
        (err) => {
          reject(new Error((err && err.type) || 'POPUP_CLOSED_OR_BLOCKED'));
        }
      );
      if (!ready) {
        reject(new Error('Google Identity Services not ready.'));
        return;
      }
      this.tokenClient.requestAccessToken({ prompt: promptMode });
    });
  },

  async driveFetch(url, options = {}) {
    const res = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        ...(options.headers || {})
      }
    });
    if (res.status === 401) {
      this.accessToken = null;
      throw new Error('AUTH_EXPIRED');
    }
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Drive API (${res.status}): ${text}`);
    }
    return res;
  },

  async findOrCreateDriveFile(initialData) {
    if (this.driveFileId) {
      try {
        const safeId = encodeURIComponent(this.driveFileId);
        await this.driveFetch(
          `https://www.googleapis.com/drive/v3/files/${safeId}?fields=id,trashed`
        );
        return this.driveFileId;
      } catch {
        this.driveFileId = null;
        safeRemoveItem(this.FILE_ID_KEY);
      }
    }

    const q = encodeURIComponent(`name='${AppConfig.DRIVE_FILE_NAME}' and trashed=false`);
    const searchRes = await this.driveFetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&spaces=drive`
    );
    const searchJson = await searchRes.json();

    if (searchJson.files && searchJson.files.length > 0) {
      this.driveFileId = searchJson.files[0].id;
      safeSetItem(this.FILE_ID_KEY, this.driveFileId);
      return this.driveFileId;
    }

    const boundary = 'expenseflow_multipart_boundary';
    const metadata = { name: AppConfig.DRIVE_FILE_NAME, mimeType: 'application/json' };
    const body =
      `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: application/json\r\n\r\n` +
      `${this.packData(initialData)}\r\n` +
      `--${boundary}--`;

    const createRes = await this.driveFetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
      {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body
      }
    );
    const created = await createRes.json();
    this.driveFileId = created.id;
    safeSetItem(this.FILE_ID_KEY, this.driveFileId);
    return this.driveFileId;
  },

  async readDriveData() {
    if (!this.driveFileId) return null;
    const safeId = encodeURIComponent(this.driveFileId);
    const res = await this.driveFetch(
      `https://www.googleapis.com/drive/v3/files/${safeId}?alt=media`
    );
    const json = await res.json();
    return this.unpackData(json, false);
  },

  async writeDriveData(data) {
    if (!this.accessToken) return false;
    await this.findOrCreateDriveFile(data);
    const safeId = encodeURIComponent(this.driveFileId);
    await this.driveFetch(
      `https://www.googleapis.com/upload/drive/v3/files/${safeId}?uploadType=media`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: this.packData(data)
      }
    );
    return true;
  },

  saveData(data, options = {}) {
    const { forceOverwrite = false } = options;
    const task = async () => {
      let merged;
      if (forceOverwrite) {
        merged = data;
      } else {
        const latestDisk = this.loadLocal();
        merged = this.mergeSnapshots(latestDisk, data, { preferOrder: 'incoming' });
      }
      appData = merged;

      const savedOk = this.saveLocal(merged);
      if (!savedOk) {
        updateSyncUI('Storage Full / Blocked', 'error');
        return false;
      }

      if (!this.isDriveOptedIn()) {
        updateSyncUI('Saved on Device', 'default');
        return true;
      }

      if (!this.accessToken) {
        updateSyncUI('Saved Locally (Sync Drive)', 'default');
        return true;
      }

      try {
        updateSyncUI('Syncing to Drive...', 'syncing');
        await this.findOrCreateDriveFile(merged);
        if (!forceOverwrite) {
          const cloudData = await this.readDriveData();
          if (cloudData) {
            merged = this.mergeSnapshots(appData, cloudData, { preferOrder: 'base' });
            appData = merged;
            this.saveLocal(merged);
            renderAll();
          }
        }
        await this.writeDriveData(merged);
        updateSyncUI('Device + Drive Synced', 'connected');
        return true;
      } catch (err) {
        Diagnostics.recordError('DriveWrite', err);
        updateSyncUI('Saved Locally (Drive paused)', 'error');
        return false;
      }
    };

    this._saveQueue = this._saveQueue.then(task, task);
    return this._saveQueue;
  }
};

/* ============================================================================
   8. SINGLE-PASS O(N) INTEGER-PAISE ANALYTICS ENGINE
   ============================================================================ */
const AnalyticsEngine = {
  _cache: null,
  _cacheData: null,

  invalidate() {
    this._cache = null;
    this._cacheData = null;
  },

  buildIndex(data = appData) {
    if (this._cache && this._cacheData === data) return this._cache;

    const expensesByMonth = new Map();
    const spentPaiseByMonth = new Map();
    const personalSpentPaiseByMonth = new Map();
    const categoryPaiseByMonth = new Map();

    for (const tx of data.expenses || []) {
      const ym = tx.date.slice(0, 7);
      const walletPaise = getTxWalletPaise(tx);
      const personalPaise = getTxPersonalPaise(tx);

      if (!expensesByMonth.has(ym)) expensesByMonth.set(ym, []);
      expensesByMonth.get(ym).push(tx);

      spentPaiseByMonth.set(ym, (spentPaiseByMonth.get(ym) || 0) + walletPaise);
      personalSpentPaiseByMonth.set(
        ym,
        (personalSpentPaiseByMonth.get(ym) || 0) + personalPaise
      );

      if (!categoryPaiseByMonth.has(ym)) categoryPaiseByMonth.set(ym, {});
      const catMap = categoryPaiseByMonth.get(ym);
      catMap[tx.category] = (catMap[tx.category] || 0) + personalPaise;
    }

    for (const list of expensesByMonth.values()) {
      list.sort(compareTransactionsDesc);
    }

    this._cacheData = data;
    this._cache = {
      expensesByMonth,
      spentPaiseByMonth,
      personalSpentPaiseByMonth,
      categoryPaiseByMonth
    };
    return this._cache;
  },

  getMonthExpenses(ym, data = appData) {
    return this.buildIndex(data).expensesByMonth.get(ym) || [];
  },

  getCategoryTotals(ym) {
    const rawPaiseMap = this.buildIndex().categoryPaiseByMonth.get(ym) || {};
    const out = {};
    Object.entries(rawPaiseMap).forEach(([cat, p]) => {
      out[cat] = fromPaise(p);
    });
    return out;
  },

  calculateMonthMetrics(targetYm, data = appData) {
    const { spentPaiseByMonth, personalSpentPaiseByMonth } = this.buildIndex(data);
    const allMonths = new Set([
      ...Object.keys(data.budgets || {}),
      ...spentPaiseByMonth.keys(),
      targetYm
    ]);
    const sortedMonths = Array.from(allMonths).sort();

    let carryForwardPaise = 0;
    let targetMonthAddedPaise = 0;
    let targetMonthSpentPaise = 0;
    let targetMonthPersonalSpentPaise = 0;
    let targetRolloverInPaise = 0;

    for (const ym of sortedMonths) {
      if (ym > targetYm) break;
      const addedPaise = toPaise((data.budgets && data.budgets[ym]) || 0);
      const spentPaise = spentPaiseByMonth.get(ym) || 0;

      if (ym === targetYm) {
        targetRolloverInPaise = carryForwardPaise;
        targetMonthAddedPaise = addedPaise;
        targetMonthSpentPaise = spentPaise;
        targetMonthPersonalSpentPaise = personalSpentPaiseByMonth.get(ym) || 0;
      }
      carryForwardPaise = carryForwardPaise + addedPaise - spentPaise;
    }

    return {
      addedThisMonth: fromPaise(targetMonthAddedPaise),
      rolloverIn: fromPaise(targetRolloverInPaise),
      totalAvailablePool: fromPaise(targetRolloverInPaise + targetMonthAddedPaise),
      spentThisMonth: fromPaise(targetMonthSpentPaise),
      personalSpentThisMonth: fromPaise(targetMonthPersonalSpentPaise),
      remainingBalance: fromPaise(carryForwardPaise)
    };
  },

  calculateUnderLimitStreak(data = appData, dailyLimitOverridePaise = null) {
    const todayIso = getLocalDateISOByOffset(0);
    const todayYm = todayIso.slice(0, 7);
    const dailyLimitPaise =
      dailyLimitOverridePaise !== null
        ? Math.max(0, Math.round(Number(dailyLimitOverridePaise) || 0))
        : getDailyLimitMetrics(todayYm, data).dailyAllowancePaise;

    if (dailyLimitPaise <= 0) {
      return { streak: 0, dailyLimitPaise: 0 };
    }

    const expenses = (data && data.expenses) || [];
    if (expenses.length === 0) {
      return { streak: 0, dailyLimitPaise };
    }

    const personalByDate = new Map();
    let earliestDate = null;

    for (const tx of expenses) {
      if (!tx || !isValidIsoDate(tx.date) || tx.date > todayIso) continue;
      if (!earliestDate || tx.date < earliestDate) {
        earliestDate = tx.date;
      }
      personalByDate.set(tx.date, (personalByDate.get(tx.date) || 0) + getTxPersonalPaise(tx));
    }

    if (!earliestDate) {
      return { streak: 0, dailyLimitPaise };
    }

    let streak = 0;
    const maxLookbackDays = 3660;
    for (let offset = 0; offset < maxLookbackDays; offset++) {
      const dateIso = getLocalDateISOByOffset(offset);
      if (dateIso < earliestDate) break;
      const dayPersonalPaise = personalByDate.get(dateIso) || 0;
      if (dayPersonalPaise <= dailyLimitPaise) {
        streak++;
      } else {
        break;
      }
    }

    return { streak, dailyLimitPaise };
  },

  getPreviousMonthYm(ym) {
    const [y, m] = ym.split('-').map(Number);
    const prevDate = new Date(y, m - 2, 1);
    const py = prevDate.getFullYear();
    const pm = String(prevDate.getMonth() + 1).padStart(2, '0');
    return `${py}-${pm}`;
  },

  calculateMoMComparison(targetYm, data = appData) {
    const prevYm = this.getPreviousMonthYm(targetYm);
    const { personalSpentPaiseByMonth, categoryPaiseByMonth } = this.buildIndex(data);
    const currPaise = personalSpentPaiseByMonth.get(targetYm) || 0;
    const prevPaise = personalSpentPaiseByMonth.get(prevYm) || 0;

    const [y, m] = targetYm.split('-').map(Number);
    const todayIso = getTodayISO();
    const daysElapsed =
      targetYm === todayIso.slice(0, 7)
        ? Math.max(1, Number(todayIso.slice(8, 10)))
        : Math.max(1, new Date(y, m, 0).getDate());
    const dailyAvg = fromPaise(Math.round(currPaise / daysElapsed));

    const hasPrev = prevPaise > 0;
    const pctChange = hasPrev ? Math.round(((currPaise - prevPaise) / prevPaise) * 100) : 0;

    const currCats = categoryPaiseByMonth.get(targetYm) || {};
    const prevCats = categoryPaiseByMonth.get(prevYm) || {};
    const allCats = new Set([...Object.keys(currCats), ...Object.keys(prevCats)]);

    let topCat = '--';
    let topDiffPaise = 0;
    allCats.forEach((cat) => {
      const diff = (currCats[cat] || 0) - (prevCats[cat] || 0);
      if (Math.abs(diff) > Math.abs(topDiffPaise)) {
        topDiffPaise = diff;
        topCat = cat;
      }
    });

    return {
      prevYm,
      currSpent: fromPaise(currPaise),
      prevSpent: fromPaise(prevPaise),
      hasPrev,
      pctChange,
      dailyAvg,
      topCat,
      topDiff: fromPaise(topDiffPaise)
    };
  }
};

/* ============================================================================
   9. APP STATE, MULTI-TAB SYNC & DOM REFERENCES
   ============================================================================ */
let appData = StorageService.loadLocal();
if (!Array.isArray(appData.shortcuts)) appData.shortcuts = [];
if (!Array.isArray(appData.recurring)) appData.recurring = [];
if (!Array.isArray(appData.deletedIds)) appData.deletedIds = [];
if (!appData.budgetUpdatedAt || typeof appData.budgetUpdatedAt !== 'object') appData.budgetUpdatedAt = {};
if (!appData.categoryCaps || typeof appData.categoryCaps !== 'object') appData.categoryCaps = {};

window.addEventListener('storage', (event) => {
  if (event.key === StorageService.STORAGE_KEY && event.newValue) {
    appData = StorageService.loadLocal();
    AnalyticsEngine.invalidate();
    renderAll();
    renderShortcutsList();
    renderRecurringList();
    renderMoreList();
  } else if (event.key === StorageService.THEME_KEY && event.newValue) {
    applyTheme(event.newValue, false);
  } else if (event.key === SoundService.SOUND_KEY) {
    updateSoundToggleUI();
    renderMoreList();
  } else if (event.key === StorageService.BUDGET_REMINDER_KEY) {
    renderReminderChip();
  }
});

let selectedMode = 'Cash';
let selectedUpiType = 'UPI Lite';
let activeMonth = getCurrentMonth();
let pendingExpenseEntry = null;
let editingTransactionId = null;
let txVisibleLimit = AppConfig.RENDER_BATCH_SIZE;
let currentDailyFormulaText = 'Auto-set: Remaining balance / days left in the month';
let previousMonthStatusByYm = {};
let isLentMode = false;
let pendingLentFilterActive = false;
let currentStreakInfo = { streak: 0, dailyLimitPaise: 0 };

// Modals & File Input
const jsonRestoreInput = document.getElementById('jsonRestoreInput');
const welcomeModal = document.getElementById('welcomeModal');
const welcomeSoundToggleBtn = document.getElementById('welcomeSoundToggleBtn');
const welcomeSoundIcon = document.getElementById('welcomeSoundIcon');
const welcomeSoundText = document.getElementById('welcomeSoundText');
const closeWelcomeBtn = document.getElementById('closeWelcomeBtn');
const rollbackRestoreBtn = document.getElementById('rollbackRestoreBtn');
const diagnosticReadout = document.getElementById('diagnosticReadout');
const openGuideBtn = document.getElementById('openGuideBtn');

const editTxModal = document.getElementById('editTxModal');
const editTxForm = document.getElementById('editTxForm');
const closeEditTxBtn = document.getElementById('closeEditTxBtn');
const cancelEditTxBtn = document.getElementById('cancelEditTxBtn');
const saveEditTxBtn = document.getElementById('saveEditTxBtn');
const editTxAmount = document.getElementById('editTxAmount');
const editTxCategory = document.getElementById('editTxCategory');
const editTxMode = document.getElementById('editTxMode');
const editTxDate = document.getElementById('editTxDate');
const editTxTime = document.getElementById('editTxTime');
const editTxNote = document.getElementById('editTxNote');
const editTxIsLent = document.getElementById('editTxIsLent');
const editTxLentFields = document.getElementById('editTxLentFields');
const editTxLentTo = document.getElementById('editTxLentTo');
const editTxLentAmount = document.getElementById('editTxLentAmount');
const editTxSettled = document.getElementById('editTxSettled');

const categoryCapsModal = document.getElementById('categoryCapsModal');
const openCategoryCapsBtn = document.getElementById('openCategoryCapsBtn');
const openCategoryCapsFooterBtn = document.getElementById('openCategoryCapsFooterBtn');
const closeCategoryCapsBtn = document.getElementById('closeCategoryCapsBtn');
const cancelCategoryCapsBtn = document.getElementById('cancelCategoryCapsBtn');
const saveCategoryCapsBtn = document.getElementById('saveCategoryCapsBtn');
const categoryCapsFormList = document.getElementById('categoryCapsFormList');

const funEditionModal = document.getElementById('funEditionModal');
const openFunEditionBtn = document.getElementById('openFunEditionBtn');
const closeFunEditionBtn = document.getElementById('closeFunEditionBtn');
const confirmFunEditionBtn = document.getElementById('confirmFunEditionBtn');
const cancelFunEditionBtn = document.getElementById('cancelFunEditionBtn');

const budgetPromptModal = document.getElementById('budgetPromptModal');
const budgetPromptTitle = document.getElementById('budgetPromptTitle');
const budgetPromptMessage = document.getElementById('budgetPromptMessage');
const promptBudgetAmount = document.getElementById('promptBudgetAmount');
const copyPrevBudgetRow = document.getElementById('copyPrevBudgetRow');
const copyPrevBudgetBtn = document.getElementById('copyPrevBudgetBtn');
const promptRecurringBox = document.getElementById('promptRecurringBox');
const promptRecurringTotal = document.getElementById('promptRecurringTotal');
const promptRecurringChecklist = document.getElementById('promptRecurringChecklist');
const applyRecurringOnlyBtn = document.getElementById('applyRecurringOnlyBtn');
const reminderDateBox = document.getElementById('reminderDateBox');
const budgetReminderDate = document.getElementById('budgetReminderDate');
const savePromptBudgetBtn = document.getElementById('savePromptBudgetBtn');
const notNowBudgetBtn = document.getElementById('notNowBudgetBtn');
const confirmReminderBtn = document.getElementById('confirmReminderBtn');

// Topbar, Mobile Quick Controls & Hub Modals
const mobileSyncDot = document.getElementById('mobileSyncDot');
const monthCalendarBox = document.getElementById('monthCalendarBox');
const activeMonthInput = document.getElementById('activeMonthInput');
const storageStatus = document.getElementById('storageStatus');
const headerShortcutsBtn = document.getElementById('headerShortcutsBtn');
const headerPlanCapsBtn = document.getElementById('headerPlanCapsBtn');
const mobileDriveBtn = document.getElementById('mobileDriveBtn');
const mobileDriveText = document.getElementById('mobileDriveText');
const mobileThemeBtn = document.getElementById('mobileThemeBtn');
const mobileThemeIcon = document.getElementById('mobileThemeIcon');
const mobileThemeText = document.getElementById('mobileThemeText');
const mobileSoundBtn = document.getElementById('mobileSoundBtn');
const mobileSoundIcon = document.getElementById('mobileSoundIcon');
const mobileSoundText = document.getElementById('mobileSoundText');

const planCapsHubModal = document.getElementById('planCapsHubModal');
const closePlanCapsHubBtn = document.getElementById('closePlanCapsHubBtn');
const donePlanCapsHubBtn = document.getElementById('donePlanCapsHubBtn');
const hubOpenRecurringBtn = document.getElementById('hubOpenRecurringBtn');
const hubOpenCapsBtn = document.getElementById('hubOpenCapsBtn');
const hubRecurringCount = document.getElementById('hubRecurringCount');
const hubCapsCount = document.getElementById('hubCapsCount');

const backupHubModal = document.getElementById('backupHubModal');
const closeBackupHubBtn = document.getElementById('closeBackupHubBtn');
const doneBackupHubBtn = document.getElementById('doneBackupHubBtn');
const hubExportJsonBtn = document.getElementById('hubExportJsonBtn');
const hubImportJsonBtn = document.getElementById('hubImportJsonBtn');
const hubExportCsvMonthBtn = document.getElementById('hubExportCsvMonthBtn');
const hubExportCsvBtn = document.getElementById('hubExportCsvBtn');

const soundToggleBtn = document.getElementById('soundToggleBtn');
const soundToggleIcon = document.getElementById('soundToggleIcon');
const soundToggleText = document.getElementById('soundToggleText');
const driveAuthBtn = document.getElementById('driveAuthBtn');
const themeToggleBtn = document.getElementById('themeToggleBtn');
const exportCsvBtn = document.getElementById('exportCsvBtn');
const exportJsonBackupBtn = document.getElementById('exportJsonBackupBtn');
const importJsonRestoreBtn = document.getElementById('importJsonRestoreBtn');
const exportAllBackupBtn = document.getElementById('exportAllBackupBtn');

// Summary Modules
const walletModule = document.getElementById('walletModule');
const monthStatusBadge = document.getElementById('monthStatusBadge');
const budgetCardLabel = document.getElementById('budgetCardLabel');
const editBudgetBtn = document.getElementById('editBudgetBtn');
const budgetTotal = document.getElementById('budgetTotal');
const budgetStatusSub = document.getElementById('budgetStatusSub');
const walletSpentMini = document.getElementById('walletSpentMini');
const walletTodayLimitBtn = document.getElementById('walletTodayLimitBtn');
const walletTodayLimitText = document.getElementById('walletTodayLimitText');
const walletSafePace = document.getElementById('walletSafePace');
const walletBudgetNudge = document.getElementById('walletBudgetNudge');
const walletNudgeText = document.getElementById('walletNudgeText');
const walletNudgeSetBtn = document.getElementById('walletNudgeSetBtn');
const dismissWalletNudgeBtn = document.getElementById('dismissWalletNudgeBtn');

const budgetReminderChip = document.getElementById('budgetReminderChip');
const budgetReminderText = document.getElementById('budgetReminderText');
const deleteReminderBtn = document.getElementById('deleteReminderBtn');

const remainingBalanceValue = document.getElementById('remainingBalanceValue');
const budgetBarFill = document.getElementById('budgetBarFill');
const remainingBalanceSub = document.getElementById('remainingBalanceSub');

const spentMonthLabel = document.getElementById('spentMonthLabel');
const monthTotal = document.getElementById('monthTotal');
const monthCount = document.getElementById('monthCount');
const todayTotal = document.getElementById('todayTotal');
const todayDateLabel = document.getElementById('todayDateLabel');
const todayStatusBadge = document.getElementById('todayStatusBadge');
const underLimitStreakPill = document.getElementById('underLimitStreakPill');
const underLimitStreakText = document.getElementById('underLimitStreakText');
const dailyAllowanceSub = document.getElementById('dailyAllowanceSub');
const dailyAllowanceText = document.getElementById('dailyAllowanceText');

const cashTotal = document.getElementById('cashTotal');
const upiLiteTotal = document.getElementById('upiLiteTotal');
const upiBankTotal = document.getElementById('upiBankTotal');

// Month-over-Month DOM
const momSubtitle = document.getElementById('momSubtitle');
const momDeltaBadge = document.getElementById('momDeltaBadge');
const momPrevLabel = document.getElementById('momPrevLabel');
const momPrevTotal = document.getElementById('momPrevTotal');
const momDailyAvg = document.getElementById('momDailyAvg');
const momTopShiftCategory = document.getElementById('momTopShiftCategory');
const momTopShiftDetail = document.getElementById('momTopShiftDetail');

// Inline Budget Drawer
const budgetDrawer = document.getElementById('budgetDrawer');
const budgetForm = document.getElementById('budgetForm');
const budgetDrawerTitle = document.getElementById('budgetDrawerTitle');
const budgetInput = document.getElementById('budgetInput');
const addFundsBtn = document.getElementById('addFundsBtn');
const replaceBudgetBtn = document.getElementById('replaceBudgetBtn');
const scheduleReminderDrawerBtn = document.getElementById('scheduleReminderDrawerBtn');
const resetBudgetBtn = document.getElementById('resetBudgetBtn');
const cancelBudgetBtn = document.getElementById('cancelBudgetBtn');

// Form, Focus Assist Bar, Collapsible Category Picker, History & Breakdown
const formCard = document.querySelector('.form-card');
const expenseForm = document.getElementById('expenseForm');
const amountHeroGroup = document.querySelector('.amount-hero-group');
const amountInput = document.getElementById('amount');
const amountAssistBar = document.getElementById('amountAssistBar');
const safeSpendPreview = document.getElementById('safeSpendPreview');
const categoryPickerGroup = document.querySelector('.category-picker-group');
const categoryInput = document.getElementById('category');
const categoryToggleBtn = document.getElementById('categoryToggleBtn');
const categoryToggleLabel = document.getElementById('categoryToggleLabel');
const categoryChipGroup = document.getElementById('categoryChipGroup');
const paymentModeGroup = document.getElementById('paymentModeGroup');
const upiSubGroup = document.getElementById('upiSubGroup');
const upiTypeGroup = document.getElementById('upiTypeGroup');
const lentToggleBtn = document.getElementById('lentToggleBtn');
const lentDrawer = document.getElementById('lentDrawer');
const lentToInput = document.getElementById('lentToInput');
const lentAmountInput = document.getElementById('lentAmountInput');
const dateInput = document.getElementById('date');
const noteInput = document.getElementById('note');
const formSubmitRow = document.querySelector('.form-submit-row');

const pendingLentFilterBtn = document.getElementById('pendingLentFilterBtn');
const pendingLentText = document.getElementById('pendingLentText');
const historyCount = document.getElementById('historyCount');
const searchInput = document.getElementById('searchInput');
const clearSearchBtn = document.getElementById('clearSearchBtn');
const filterCategory = document.getElementById('filterCategory');
const filterPayment = document.getElementById('filterPayment');
const transactionList = document.getElementById('transactionList');
const breakdownMonthLabel = document.getElementById('breakdownMonthLabel');
const categoryDonut = document.getElementById('categoryDonut');

const recentList = document.getElementById('recentList');
const recentCount = document.getElementById('recentCount');
const recentSeeAllBtn = document.getElementById('recentSeeAllBtn');

// Shared Toast (Undo-Add & Undo-Delete)
const toastEl = document.getElementById('mobileToast');
const toastTextEl = document.getElementById('mobileToastText');
const toastUndoBtn = document.getElementById('mobileToastUndoBtn');
let pendingUndoAction = null;
let toastTimer = null;

function showAppToast(message, undoHandler = null, durationMs = 2600) {
  if (!toastEl || !toastTextEl) return;
  toastTextEl.textContent = message;
  pendingUndoAction = typeof undoHandler === 'function' ? undoHandler : null;
  if (toastUndoBtn) {
    toastUndoBtn.classList.toggle('hidden', !pendingUndoAction);
  }
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(
    () => {
      toastEl.classList.remove('show');
      pendingUndoAction = null;
    },
    pendingUndoAction ? 4500 : durationMs
  );
}

onEl(toastUndoBtn, 'click', async () => {
  if (!pendingUndoAction) return;
  const fn = pendingUndoAction;
  pendingUndoAction = null;
  toastEl.classList.remove('show');
  await fn();
});

/* ============================================================================
   10. FORMATTING, COLLAPSIBLE CATEGORY PICKER & TRANSACTION ROW BUILDER
   ============================================================================ */
function populateCategorySelects() {
  const scCategory = document.getElementById('scCategory');
  const recCategory = document.getElementById('recCategory');
  const smsParsedCatSel = document.getElementById('smsParsedCategory');
  const sharedReceiptCatSel = document.getElementById('sharedReceiptCategory');
  const formSelects = [
    categoryInput,
    editTxCategory,
    scCategory,
    recCategory,
    smsParsedCatSel,
    sharedReceiptCatSel
  ].filter(Boolean);

  formSelects.forEach((sel) => {
    clearEl(sel);
    CATEGORIES.forEach((c) => {
      sel.appendChild(createEl('option', { value: c.value, text: c.label }));
    });
  });

  if (filterCategory) {
    clearEl(filterCategory);
    filterCategory.appendChild(createEl('option', { value: 'ALL', text: 'All Categories' }));
    CATEGORIES.forEach((c) => {
      filterCategory.appendChild(createEl('option', { value: c.value, text: c.label }));
    });
  }

  renderCategoryChips();
  syncCategoryChipsUI(categoryInput ? categoryInput.value : CATEGORIES[0].value);
}

function setCategoryPickerOpen(isOpen) {
  if (!categoryChipGroup || !categoryToggleBtn) return;
  const nextOpen = Boolean(isOpen);
  categoryChipGroup.classList.toggle('is-open', nextOpen);
  categoryChipGroup.setAttribute('aria-hidden', nextOpen ? 'false' : 'true');
  categoryToggleBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
  if (nextOpen && typeof scrollAddExpenseIntoView === 'function') {
    scrollAddExpenseIntoView({ preferSubmitRow: true, delayMs: 220 });
  }
}

function renderCategoryChips() {
  if (!categoryChipGroup || !categoryInput) return;
  const currentVal = categoryInput.value || CATEGORIES[0].value;
  clearEl(categoryChipGroup);

  CATEGORIES.forEach((c) => {
    const isActive = c.value === currentVal;
    const chip = createEl(
      'button',
      {
        type: 'button',
        cls: `cat-chip ${c.cls}${isActive ? ' active' : ''}`,
        dataset: { catValue: c.value },
        attrs: { role: 'radio', 'aria-checked': isActive ? 'true' : 'false' }
      },
      [
        createEl('span', { cls: 'cat-chip-dot', attrs: { 'aria-hidden': 'true' } }),
        createEl('span', { text: c.shortLabel })
      ]
    );
    categoryChipGroup.appendChild(chip);
  });
}

function syncCategoryChipsUI(val) {
  const safeVal = VALID_CATEGORIES.has(val) ? val : CATEGORIES[0].value;
  const meta = CATEGORY_META[safeVal] || CATEGORIES[0];

  if (categoryToggleBtn) {
    CATEGORIES.forEach((c) => categoryToggleBtn.classList.remove(c.cls));
    categoryToggleBtn.classList.add(meta.cls);
  }
  if (categoryToggleLabel) {
    categoryToggleLabel.textContent = meta.label;
  }

  if (!categoryChipGroup) return;
  const chips = categoryChipGroup.querySelectorAll('.cat-chip');
  chips.forEach((chip) => {
    const active = chip.dataset.catValue === safeVal;
    chip.classList.toggle('active', active);
    chip.setAttribute('aria-checked', active ? 'true' : 'false');
  });
}

onEl(categoryToggleBtn, 'click', () => {
  if (!categoryChipGroup) return;
  const currentlyOpen = categoryChipGroup.classList.contains('is-open');
  setCategoryPickerOpen(!currentlyOpen);
});

onEl(categoryChipGroup, 'click', (e) => {
  const chip = e.target.closest('.cat-chip');
  if (!chip || !categoryInput) return;
  const val = chip.dataset.catValue;
  if (!VALID_CATEGORIES.has(val)) return;
  categoryInput.value = val;
  syncCategoryChipsUI(val);
  setCategoryPickerOpen(false);
  updateSafeSpendPreview();
});

onEl(categoryInput, 'change', () => {
  syncCategoryChipsUI(categoryInput.value);
  updateSafeSpendPreview();
});

document.addEventListener('click', (e) => {
  if (!categoryPickerGroup || !categoryChipGroup || !categoryChipGroup.classList.contains('is-open')) {
    return;
  }
  if (!categoryPickerGroup.contains(e.target)) {
    setCategoryPickerOpen(false);
  }
});

function getTodayISO() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60000).toISOString().split('T')[0];
}

function getCurrentMonth() {
  return getTodayISO().slice(0, 7);
}

function formatINR(num) {
  const clean = roundMoney(num);
  const abs = Math.abs(clean);
  const prefix = clean < 0 ? '-₹' : '₹';
  return (
    prefix +
    abs.toLocaleString('en-IN', {
      minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2
    })
  );
}

function formatMonthLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(y, m - 1, 1);
  return dt.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

function formatDateReadable(iso) {
  if (!isValidIsoDate(iso)) return iso || '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getRemainingDaysInMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  const totalDays = new Date(y, m, 0).getDate();
  const todayIso = getTodayISO();
  const currentYm = todayIso.slice(0, 7);
  if (ym === currentYm) {
    const todayDay = Number(todayIso.slice(8, 10));
    return Math.max(1, totalDays - todayDay + 1);
  }
  return Math.max(1, totalDays);
}

function getDailyLimitMetrics(targetYm = activeMonth, data = appData) {
  const metrics = AnalyticsEngine.calculateMonthMetrics(targetYm, data);
  const todayIso = getTodayISO();
  const todayExpenses = AnalyticsEngine.getMonthExpenses(todayIso.slice(0, 7), data).filter(
    (e) => e.date === todayIso
  );
  const todaySpentPaise = todayExpenses.reduce((s, e) => s + getTxPersonalPaise(e), 0);
  const todayWalletSpentPaise = todayExpenses.reduce((s, e) => s + getTxWalletPaise(e), 0);
  const daysLeft = getRemainingDaysInMonth(targetYm);
  const balanceStartOfTodayPaise =
    targetYm === todayIso.slice(0, 7)
      ? toPaise(metrics.remainingBalance) + todayWalletSpentPaise
      : toPaise(metrics.remainingBalance);
  const dailyAllowancePaise =
    balanceStartOfTodayPaise > 0 ? Math.round(balanceStartOfTodayPaise / daysLeft) : 0;
  const todayLeftPaise = dailyAllowancePaise - todaySpentPaise;

  return {
    metrics,
    daysLeft,
    todayIso,
    todaySpentPaise,
    todayWalletSpentPaise,
    dailyAllowancePaise,
    todayLeftPaise
  };
}

function setStatusClass(el, status) {
  if (!el) return;
  el.classList.remove('status-green', 'status-yellow', 'status-red');
  el.classList.add(`status-${status}`);
}

function setWidthClass(el, pct) {
  if (!el) return;
  const clamped = Math.min(100, Math.max(0, Math.round(Number(pct) || 0)));
  Array.from(el.classList).forEach((cls) => {
    if (/^w-\d+$/.test(cls)) el.classList.remove(cls);
  });
  el.classList.add(`w-${clamped}`);
}

function updateDriveButtonsUI(state = 'default') {
  const connected = Boolean(StorageService.accessToken);
  const optedIn = StorageService.isDriveOptedIn();

  if (driveAuthBtn) {
    driveAuthBtn.classList.toggle('connected', connected);
    driveAuthBtn.textContent = connected
      ? 'Sync Drive Now'
      : optedIn
        ? 'Sync Drive'
        : 'Backup to Drive';
  }

  if (mobileDriveBtn) {
    mobileDriveBtn.classList.toggle('connected', connected);
  }
  if (mobileDriveText) {
    if (state === 'syncing') mobileDriveText.textContent = 'Syncing...';
    else if (connected) mobileDriveText.textContent = 'Drive Synced';
    else if (optedIn) mobileDriveText.textContent = 'Sync Drive';
    else mobileDriveText.textContent = 'Backup to Drive';
  }
}

function updateSyncUI(text, state = 'default') {
  if (storageStatus) {
    storageStatus.textContent = text;
    storageStatus.className = 'storage-badge desktop-only';
    if (state === 'connected') storageStatus.classList.add('connected');
    if (state === 'syncing') storageStatus.classList.add('syncing');
    if (state === 'error') storageStatus.classList.add('error');
  }
  if (mobileSyncDot) {
    mobileSyncDot.className = 'mobile-sync-dot mobile-only';
    if (state === 'syncing') mobileSyncDot.classList.add('syncing');
    if (state === 'error') mobileSyncDot.classList.add('error');
    mobileSyncDot.title = text;
    mobileSyncDot.setAttribute('aria-label', text);
  }
  updateDriveButtonsUI(state);
  renderMoreList();
}

function updateSoundToggleUI() {
  const on = SoundService.isEnabled();
  const label = on ? 'Sound: On' : 'Sound: Off';
  const iconName = on ? 'volumeOn' : 'volumeOff';

  if (soundToggleText) soundToggleText.textContent = label;
  setSvgIcon(soundToggleIcon, iconName);

  if (welcomeSoundText) welcomeSoundText.textContent = label;
  setSvgIcon(welcomeSoundIcon, iconName);
  if (welcomeSoundToggleBtn) {
    welcomeSoundToggleBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  if (mobileSoundText) mobileSoundText.textContent = label;
  setSvgIcon(mobileSoundIcon, iconName);
  if (mobileSoundBtn) {
    mobileSoundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    mobileSoundBtn.classList.toggle('is-active', on);
  }
}

function handleToggleSound() {
  const enabled = SoundService.toggle();
  renderMoreList();
  showAppToast(enabled ? 'Sound effects enabled' : 'Sound effects muted');
}

onEl(welcomeSoundToggleBtn, 'click', handleToggleSound);
onEl(soundToggleBtn, 'click', handleToggleSound);
onEl(mobileSoundBtn, 'click', handleToggleSound);

function buildTransactionRowNode(e) {
  const meta = MODE_META[e.mode] || MODE_META.Cash;
  const dateText = formatDateReadable(e.date);
  const cleanTime = normalizeTime12Hour(e.time);
  const modeDisplay = cleanTime ? `${meta.label} • ${cleanTime}` : meta.label;
  const metaText = e.note ? `${dateText} • ${e.note}` : dateText;

  const isLentTx = Boolean(e.isLent);
  const isSettledTx = Boolean(isLentTx && e.settled);
  const lentAmt = isLentTx ? fromPaise(getTxLentPaise(e)) : 0;
  const lentToName = isLentTx ? sanitizeText(e.lentTo || '', 40) : '';

  let lentBadgeNode = null;
  let settleBtn = null;

  if (isLentTx && !isSettledTx) {
    const lentLabel = lentToName
      ? `Lent to ${lentToName} • ${formatINR(lentAmt)}`
      : `Lent • ${formatINR(lentAmt)}`;
    lentBadgeNode = createEl('span', { cls: 'badge badge-lent', text: lentLabel });
    settleBtn = createEl('button', {
      type: 'button',
      cls: 'tx-settle-btn',
      dataset: { settleId: e.id },
      attrs: {
        'aria-label': lentToName
          ? `Settle ${formatINR(lentAmt)} lent to ${lentToName}`
          : `Settle ${formatINR(lentAmt)} lent`,
        title: 'Mark settled & refund to wallet'
      },
      text: 'Settle'
    });
  } else if (isSettledTx) {
    const settledLabel = lentToName ? `Settled • ${lentToName}` : 'Settled';
    lentBadgeNode = createEl('button', {
      type: 'button',
      cls: 'badge badge-settled badge-settled-btn',
      dataset: { unsettleId: e.id },
      attrs: {
        'aria-label': `Undo settled status for ${formatINR(lentAmt)}`,
        title: 'Tap to mark unsettled'
      },
      text: settledLabel
    });
  }

  const editBtn = createEl(
    'button',
    {
      type: 'button',
      cls: 'tx-action-btn',
      dataset: { editId: e.id },
      attrs: {
        'aria-label': `Edit ${e.category} ${formatINR(e.amount)}`,
        title: 'Edit expense'
      }
    },
    createSvg('edit', 'ui-svg-xs')
  );

  const delBtn = createEl(
    'button',
    {
      type: 'button',
      cls: 'tx-action-btn delete-btn',
      dataset: { deleteId: e.id },
      attrs: {
        'aria-label': `Delete ${e.category} ${formatINR(e.amount)}`,
        title: 'Delete expense'
      }
    },
    createSvg('close', 'ui-svg-xs')
  );

  const rowCls = isLentTx
    ? isSettledTx
      ? 'tx-item tx-item-settled'
      : 'tx-item tx-item-lent'
    : 'tx-item';

  return createEl('div', { cls: rowCls }, [
    createEl('div', { cls: 'tx-left' }, [
      createEl('div', { cls: 'tx-title-row' }, [
        createEl('span', { cls: 'tx-category', text: e.category }),
        createEl('span', { cls: `badge ${meta.cls}`, text: modeDisplay }),
        lentBadgeNode
      ]),
      createEl('div', { cls: 'tx-meta', text: metaText })
    ]),
    createEl('div', { cls: 'tx-right' }, [
      createEl('span', { cls: 'tx-amount', text: formatINR(e.amount) }),
      settleBtn,
      editBtn,
      delBtn
    ])
  ]);
}

/* ============================================================================
   11. QUICK RUPEE BUMPS + LIVE SAFE-SPEND IMPACT PREVIEW
   ============================================================================ */
let assistCloseTimer = null;

function openAmountAssistBar() {
  if (!amountAssistBar) return;
  clearTimeout(assistCloseTimer);
  amountAssistBar.classList.add('is-open');
  amountAssistBar.setAttribute('aria-hidden', 'false');
  updateSafeSpendPreview();
}

function closeAmountAssistBar() {
  if (!amountAssistBar) return;
  amountAssistBar.classList.remove('is-open');
  amountAssistBar.setAttribute('aria-hidden', 'true');
}

function updateSafeSpendPreview() {
  if (!safeSpendPreview || !amountInput) return;

  const rawStr = amountInput.value.trim();
  const enteredAmt = rawStr ? parseStrictAmount(rawStr) : 0;
  const enteredPaise = enteredAmt ? toPaise(enteredAmt) : 0;
  let personalImpactPaise = enteredPaise;
  if (isLentMode && enteredPaise > 0) {
    const rawLentStr = lentAmountInput ? lentAmountInput.value.trim() : '';
    const parsedLentAmt = rawLentStr ? parseStrictAmount(rawLentStr) : enteredAmt;
    const lentImpactPaise =
      parsedLentAmt !== null ? Math.min(enteredPaise, toPaise(parsedLentAmt)) : 0;
    personalImpactPaise = Math.max(0, enteredPaise - lentImpactPaise);
  }

  const entryDate = dateInput && isValidIsoDate(dateInput.value) ? dateInput.value : getTodayISO();
  const targetYm = entryDate.slice(0, 7);
  const selectedCat =
    categoryInput && VALID_CATEGORIES.has(categoryInput.value) ? categoryInput.value : 'Food';

  const { metrics, dailyAllowancePaise, todayLeftPaise, todayIso } = getDailyLimitMetrics(targetYm);
  const isToday = entryDate === todayIso;
  const hasPool = metrics.totalAvailablePool > 0 || metrics.remainingBalance > 0;

  const catCap = Number((appData.categoryCaps && appData.categoryCaps[selectedCat]) || 0);
  const catCapPaise = toPaise(catCap);
  const catTotals = AnalyticsEngine.getCategoryTotals(targetYm);
  const catSpentPaise = toPaise(catTotals[selectedCat] || 0);

  safeSpendPreview.classList.remove('is-muted', 'is-warn', 'is-over');

  if (rawStr && enteredAmt === null) {
    safeSpendPreview.textContent = 'Enter a valid amount (max 2 decimals)';
    safeSpendPreview.classList.add('is-warn');
    return;
  }

  if (hasPool && isToday && dailyAllowancePaise > 0) {
    const afterTodayPaise = todayLeftPaise - personalImpactPaise;
    let msg = '';
    let tone = '';

    if (enteredPaise === 0) {
      msg =
        todayLeftPaise >= 0
          ? `Today left: ${formatINR(fromPaise(todayLeftPaise))}`
          : `Over today's limit by ${formatINR(fromPaise(Math.abs(todayLeftPaise)))}`;
      tone = todayLeftPaise < 0 ? 'is-warn' : 'is-muted';
    } else if (afterTodayPaise >= 0) {
      msg = `Today left: ${formatINR(fromPaise(todayLeftPaise))} → ${formatINR(fromPaise(afterTodayPaise))}`;
    } else {
      msg = `Today left: ${formatINR(fromPaise(todayLeftPaise))} → Over by ${formatINR(fromPaise(Math.abs(afterTodayPaise)))}`;
      tone = 'is-warn';
    }

    if (catCapPaise > 0) {
      const catAfterPaise = catCapPaise - (catSpentPaise + personalImpactPaise);
      if (catAfterPaise < 0) {
        msg += ` • ${selectedCat} over cap by ${formatINR(fromPaise(Math.abs(catAfterPaise)))}`;
        tone = 'is-over';
      } else {
        msg += ` • ${selectedCat} cap left: ${formatINR(fromPaise(catAfterPaise))}`;
        if (!tone && (catSpentPaise + personalImpactPaise) / catCapPaise >= 0.8) {
          tone = 'is-warn';
        }
      }
    }

    if (toPaise(metrics.remainingBalance) - enteredPaise < 0) {
      tone = 'is-over';
    }

    safeSpendPreview.textContent = msg;
    if (tone) safeSpendPreview.classList.add(tone);
    return;
  }

  if (catCapPaise > 0) {
    const catLeftPaise = catCapPaise - catSpentPaise;
    const catAfterPaise = catLeftPaise - personalImpactPaise;
    if (enteredPaise === 0) {
      safeSpendPreview.textContent =
        catLeftPaise >= 0
          ? `${selectedCat} cap left: ${formatINR(fromPaise(catLeftPaise))}`
          : `${selectedCat} over cap by ${formatINR(fromPaise(Math.abs(catLeftPaise)))}`;
      safeSpendPreview.classList.add(catLeftPaise < 0 ? 'is-over' : 'is-muted');
    } else if (catAfterPaise >= 0) {
      safeSpendPreview.textContent = `${selectedCat} cap: ${formatINR(fromPaise(catLeftPaise))} → ${formatINR(fromPaise(catAfterPaise))}`;
      if ((catSpentPaise + personalImpactPaise) / catCapPaise >= 0.8) {
        safeSpendPreview.classList.add('is-warn');
      }
    } else {
      safeSpendPreview.textContent = `${selectedCat} cap: Over by ${formatINR(fromPaise(Math.abs(catAfterPaise)))}`;
      safeSpendPreview.classList.add('is-over');
    }
    return;
  }

  if (hasPool) {
    const balPaise = toPaise(metrics.remainingBalance);
    const afterBalPaise = balPaise - enteredPaise;
    if (enteredPaise === 0) {
      safeSpendPreview.textContent = `Month balance left: ${formatINR(fromPaise(balPaise))}`;
      safeSpendPreview.classList.add('is-muted');
    } else {
      safeSpendPreview.textContent = `Balance: ${formatINR(fromPaise(balPaise))} → ${formatINR(fromPaise(afterBalPaise))}`;
      if (afterBalPaise < 0) safeSpendPreview.classList.add('is-warn');
    }
    return;
  }

  safeSpendPreview.textContent = 'Set a monthly budget to see live safe-spend impact';
  safeSpendPreview.classList.add('is-muted');
}

onEl(amountInput, 'focus', openAmountAssistBar);
onEl(amountInput, 'input', updateSafeSpendPreview);
onEl(dateInput, 'change', updateSafeSpendPreview);

onEl(amountHeroGroup, 'focusout', (e) => {
  clearTimeout(assistCloseTimer);
  const nextFocus = e.relatedTarget;
  if (nextFocus && amountHeroGroup && amountHeroGroup.contains(nextFocus)) return;
  assistCloseTimer = setTimeout(() => {
    const active = document.activeElement;
    if (!amountHeroGroup || !amountHeroGroup.contains(active)) {
      closeAmountAssistBar();
    }
  }, 120);
});

onEl(amountAssistBar, 'mousedown', (e) => {
  if (e.target.closest('button')) {
    e.preventDefault();
  }
});

onEl(amountAssistBar, 'click', (e) => {
  const bumpBtn = e.target.closest('[data-bump]');
  if (bumpBtn && amountInput) {
    const addRupees = Number(bumpBtn.dataset.bump);
    if (!Number.isFinite(addRupees) || addRupees <= 0) return;
    const current = amountInput.value.trim() ? parseStrictAmount(amountInput.value) || 0 : 0;
    const nextVal = Math.min(
      AppConfig.MAX_AMOUNT,
      fromPaise(toPaise(current) + toPaise(addRupees))
    );
    amountInput.value = nextVal % 1 === 0 ? String(nextVal) : nextVal.toFixed(2);
    amountInput.focus();
    updateSafeSpendPreview();
    return;
  }

  if (e.target.closest('#amountClearBtn') && amountInput) {
    amountInput.value = '';
    amountInput.focus();
    updateSafeSpendPreview();
  }
});

/* ============================================================================
   12. EDIT EXISTING TRANSACTION MODAL
   ============================================================================ */
function syncEditTxLentFieldsUI(isOpen) {
  const open = Boolean(isOpen);
  if (editTxLentFields) {
    editTxLentFields.classList.toggle('hidden', !open);
    editTxLentFields.setAttribute('aria-hidden', open ? 'false' : 'true');
  }
}

onEl(editTxIsLent, 'change', () => {
  const checked = Boolean(editTxIsLent && editTxIsLent.checked);
  syncEditTxLentFieldsUI(checked);
  if (!checked && editTxSettled) {
    editTxSettled.checked = false;
  }
});

function openEditTransactionModal(id) {
  const numId = normalizeId(id);
  const tx = appData.expenses.find((item) => normalizeId(item.id) === numId);
  if (!tx || !editTxModal) return;

  editingTransactionId = numId;
  if (editTxAmount) editTxAmount.value = tx.amount;
  if (editTxCategory) editTxCategory.value = VALID_CATEGORIES.has(tx.category) ? tx.category : 'Other';
  if (editTxMode) editTxMode.value = tx.mode === 'UPI Bank' ? 'Bank Account' : tx.mode;
  if (editTxDate) editTxDate.value = tx.date;
  if (editTxTime) editTxTime.value = time12To24Hour(tx.time || '');
  if (editTxNote) editTxNote.value = tx.note || '';

  const isLentTx = Boolean(tx.isLent);
  if (editTxIsLent) editTxIsLent.checked = isLentTx;
  if (editTxLentTo) editTxLentTo.value = isLentTx ? tx.lentTo || '' : '';
  if (editTxLentAmount) {
    editTxLentAmount.value = isLentTx && tx.lentAmount !== undefined ? String(tx.lentAmount) : '';
  }
  if (editTxSettled) editTxSettled.checked = Boolean(isLentTx && tx.settled);
  syncEditTxLentFieldsUI(isLentTx);

  openModalWithFocus(editTxModal, editTxAmount);
}

function closeEditTransactionModal() {
  editingTransactionId = null;
  closeModal(editTxModal);
}

bindSingleTapAction(closeEditTxBtn, 'editTx:close', closeEditTransactionModal);
bindSingleTapAction(cancelEditTxBtn, 'editTx:cancel', closeEditTransactionModal);

onEl(editTxForm, 'submit', (e) => {
  e.preventDefault();
  if (saveEditTxBtn) saveEditTxBtn.click();
});

bindSingleTapAction(saveEditTxBtn, 'editTx:save', async () => {
  if (!editingTransactionId || !canPerformMutation()) return;
  const amt = parseStrictAmount(editTxAmount ? editTxAmount.value : '');
  if (amt === null) {
    if (editTxAmount) editTxAmount.focus();
    showAppToast('Enter a valid amount between ₹0.01 and ₹10,00,00,000');
    return;
  }
  if (!editTxDate || !isValidIsoDate(editTxDate.value)) {
    if (editTxDate) editTxDate.focus();
    showAppToast('Select a valid date (2000–2099)');
    return;
  }

  const idx = appData.expenses.findIndex((item) => normalizeId(item.id) === editingTransactionId);
  if (idx === -1) {
    closeEditTransactionModal();
    return;
  }

  const cat = editTxCategory && VALID_CATEGORIES.has(editTxCategory.value) ? editTxCategory.value : 'Other';
  const mode = editTxMode && VALID_MODES.has(editTxMode.value) ? editTxMode.value : 'Cash';
  const rawTimeInput = editTxTime ? editTxTime.value.trim() : '';
  const updatedTime12 = rawTimeInput ? time24To12Hour(rawTimeInput) : '';
  const prevTx = appData.expenses[idx];

  const updatedTx = {
    ...prevTx,
    amount: amt,
    category: cat,
    mode,
    date: editTxDate.value,
    note: sanitizeText(editTxNote ? editTxNote.value : '', 60),
    updatedAt: Date.now()
  };

  if (updatedTime12) {
    const editedTime24 = time12To24Hour(updatedTime12);
    const computedTs = editedTime24
      ? new Date(`${editTxDate.value}T${editedTime24}:00`).getTime()
      : NaN;
    updatedTx.time = updatedTime12;
    updatedTx.timestamp = Number.isFinite(computedTs) && computedTs > 0
      ? computedTs
      : buildEpochFromDateAndTime(editTxDate.value, updatedTime12, 0);
  } else {
    delete updatedTx.time;
    delete updatedTx.timestamp;
  }

  let becameSettled = false;
  if (editTxIsLent && editTxIsLent.checked) {
    const rawEditLent = editTxLentAmount ? editTxLentAmount.value.trim() : '';
    let editedLentAmt = amt;
    if (rawEditLent) {
      const parsedEditLent = parseStrictAmount(rawEditLent);
      if (parsedEditLent === null || toPaise(parsedEditLent) > toPaise(amt)) {
        if (editTxLentAmount) editTxLentAmount.focus();
        showAppToast('Lent amount must be between ₹0.01 and the total amount');
        return;
      }
      editedLentAmt = parsedEditLent;
    }
    const editedSettled = Boolean(editTxSettled && editTxSettled.checked);
    becameSettled = editedSettled && !prevTx.settled;
    updatedTx.isLent = true;
    updatedTx.lentAmount = editedLentAmt;
    updatedTx.lentTo = sanitizeText(editTxLentTo ? editTxLentTo.value : '', 40);
    updatedTx.settled = editedSettled;
    updatedTx.settledAt = editedSettled
      ? prevTx.settled && prevTx.settledAt
        ? prevTx.settledAt
        : Date.now()
      : null;
  } else {
    delete updatedTx.isLent;
    delete updatedTx.lentAmount;
    delete updatedTx.lentTo;
    delete updatedTx.settled;
    delete updatedTx.settledAt;
  }

  appData.expenses[idx] = updatedTx;

  const editedMonth = editTxDate.value.slice(0, 7);
  if (editedMonth !== activeMonth) {
    activeMonth = editedMonth;
    if (activeMonthInput) activeMonthInput.value = activeMonth;
  }

  closeEditTransactionModal();
  renderAll({ targetYm: editedMonth });
  if (becameSettled) SoundService.play('added');
  await StorageService.saveData(appData);
  showAppToast(becameSettled ? 'Transaction settled & refunded' : 'Transaction updated');
});

/* ============================================================================
   13. PER-CATEGORY MONTHLY SPENDING CAPS & HUB MODALS
   ============================================================================ */
function openCategoryCapsModal() {
  if (!categoryCapsFormList || !categoryCapsModal) return;
  const caps = appData.categoryCaps || {};
  clearEl(categoryCapsFormList);

  CATEGORIES.forEach((cat) => {
    const currentVal = caps[cat.value] ? String(Number(caps[cat.value])) : '';
    const row = createEl('div', { cls: `cap-input-row ${cat.cls}` }, [
      createEl('span', { cls: 'cap-input-label' }, [
        createEl('span', { cls: 'donut-dot' }),
        createEl('span', { text: cat.label })
      ]),
      createEl('input', {
        type: 'number',
        value: currentVal,
        dataset: { capCat: cat.value },
        attrs: {
          min: '0.01',
          max: '100000000',
          step: '0.01',
          inputmode: 'decimal',
          placeholder: 'No cap',
          'aria-label': `Monthly cap for ${cat.label}`
        }
      })
    ]);
    categoryCapsFormList.appendChild(row);
  });

  const firstInput = categoryCapsFormList.querySelector('input');
  openModalWithFocus(categoryCapsModal, firstInput);
}

function openPlanCapsHubModal() {
  if (!planCapsHubModal) return;
  if (hubRecurringCount) hubRecurringCount.textContent = String((appData.recurring || []).length);
  if (hubCapsCount) hubCapsCount.textContent = String(Object.keys(appData.categoryCaps || {}).length);
  openModalWithFocus(planCapsHubModal, hubOpenRecurringBtn);
}

function openBackupHubModal() {
  if (!backupHubModal) return;
  if (backupHubModal.classList.contains('hidden')) {
    pushModalHistoryState('backup');
  }
  openModalWithFocus(backupHubModal, hubExportJsonBtn);
}

function closeBackupHubModal(fromPopState = false) {
  if (!backupHubModal || backupHubModal.classList.contains('hidden')) return;
  closeModal(backupHubModal);
  if (!fromPopState && window.history && window.history.replaceState && window.history.state && window.history.state.modal === 'backup') {
    try { window.history.replaceState({ tab: getCurrentTab() }, ''); } catch { /* ignore */ }
  }
}

onEl(headerPlanCapsBtn, 'click', openPlanCapsHubModal);
onEl(closePlanCapsHubBtn, 'click', () => closeModal(planCapsHubModal));
onEl(donePlanCapsHubBtn, 'click', () => closeModal(planCapsHubModal));
onEl(hubOpenRecurringBtn, 'click', () => {
  closeModal(planCapsHubModal);
  openRecurringModal();
});
onEl(hubOpenCapsBtn, 'click', () => {
  closeModal(planCapsHubModal);
  openCategoryCapsModal();
});

onEl(closeBackupHubBtn, 'click', () => closeBackupHubModal(false));
onEl(doneBackupHubBtn, 'click', () => closeBackupHubModal(false));
onEl(hubExportJsonBtn, 'click', () => {
  closeBackupHubModal(false);
  downloadJsonSnapshot();
});
onEl(hubImportJsonBtn, 'click', () => {
  closeBackupHubModal(false);
  triggerJsonRestorePicker();
});
onEl(hubExportCsvMonthBtn, 'click', () => {
  closeBackupHubModal(false);
  const monthExpenses = AnalyticsEngine.getMonthExpenses(activeMonth);
  if (monthExpenses.length === 0) {
    showAppToast(`No expenses recorded in ${formatMonthLabel(activeMonth)}`);
    return;
  }
  downloadExpensesCsv(monthExpenses, activeMonth);
});
onEl(hubExportCsvBtn, 'click', () => {
  closeBackupHubModal(false);
  downloadExpensesCsv(appData.expenses, 'All_Months_Backup');
});

onEl(openCategoryCapsBtn, 'click', openCategoryCapsModal);
onEl(openCategoryCapsFooterBtn, 'click', openCategoryCapsModal);
bindSingleTapAction(closeCategoryCapsBtn, 'caps:close', () => closeModal(categoryCapsModal));
bindSingleTapAction(cancelCategoryCapsBtn, 'caps:cancel', () => closeModal(categoryCapsModal));

bindSingleTapAction(saveCategoryCapsBtn, 'caps:save', async () => {
  if (!canPerformMutation() || !categoryCapsFormList) return;
  const nextCaps = {};
  const inputs = Array.from(categoryCapsFormList.querySelectorAll('input[data-cap-cat]'));
  for (const inp of inputs) {
    const cat = inp.dataset.capCat;
    const rawVal = inp.value.trim();
    if (!rawVal) continue;
    const num = parseStrictNonNegativeAmount(rawVal);
    if (num === null) {
      inp.focus();
      showAppToast(`Invalid cap for ${cat}`);
      return;
    }
    if (num >= AppConfig.MIN_AMOUNT && VALID_CATEGORIES.has(cat)) {
      nextCaps[cat] = num;
    }
  }

  appData.categoryCaps = nextCaps;
  appData.categoryCapsUpdatedAt = Date.now();
  closeModal(categoryCapsModal);
  renderAll();
  renderMoreList();
  await StorageService.saveData(appData);
  showAppToast('Category caps saved');
});

/* ============================================================================
   14. JSON FULL-STATE BACKUP, RESTORE (CAPPED) & ROLLBACK
   ============================================================================ */
function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function downloadJsonSnapshot() {
  const jsonStr = StorageService.packData(appData);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
  triggerBlobDownload(blob, `TrackYourRupee_Snapshot_${getTodayISO()}.json`);
  showAppToast('Full JSON snapshot downloaded');
}

function triggerJsonRestorePicker() {
  if (!jsonRestoreInput) return;
  jsonRestoreInput.value = '';
  jsonRestoreInput.click();
}

onEl(exportJsonBackupBtn, 'click', downloadJsonSnapshot);
onEl(importJsonRestoreBtn, 'click', triggerJsonRestorePicker);

onEl(jsonRestoreInput, 'change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  if (file.size > AppConfig.MAX_IMPORT_BYTES) {
    showAppToast('Backup file exceeds 2 MB limit');
    return;
  }

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || (parsed.e === undefined && parsed.expenses === undefined)) {
      showAppToast('Invalid TrackYourRupee JSON backup file');
      return;
    }

    const rawExpCount = Array.isArray(parsed.e)
      ? parsed.e.length
      : Array.isArray(parsed.expenses)
        ? parsed.expenses.length
        : 0;
    const wasTruncated = rawExpCount > AppConfig.MAX_IMPORT_EXPENSES;

    const unpacked = StorageService.unpackData(parsed, true);

    // Snapshot first, so rollback returns the exact pre-restore state
    StorageService.createPreRestoreSafetySnapshot(appData);

    const deletedMarkers = new Set(normalizeTombstones(appData.deletedIds).map((t) => t.id));
    [...unpacked.expenses, ...unpacked.shortcuts, ...unpacked.recurring].forEach((item) => {
      if (deletedMarkers.has(item.id)) item.updatedAt = getReviveTimestamp(item.id);
    });
    // Let the backup bring back budgets that were reset on this device
    Object.keys(unpacked.budgets).forEach((ym) => {
      if (appData.budgets[ym] === undefined) unpacked.budgetUpdatedAt[ym] = Date.now();
    });
    appData = StorageService.mergeSnapshots(appData, unpacked, { preferOrder: 'incoming' });

    const savedOk = await StorageService.saveData(appData);
    renderAll();
    renderMoreList();
    updateDiagnosticsReadout();

    if (savedOk) {
      const capNotice = wasTruncated ? ` (capped at ${AppConfig.MAX_IMPORT_EXPENSES})` : '';
      showAppToast(`Restored ${unpacked.expenses.length} entries${capNotice}`);
    }
  } catch (err) {
    Diagnostics.recordError('JsonRestore', err);
    showAppToast('Could not read JSON backup file');
  }
});

onEl(rollbackRestoreBtn, 'click', async () => {
  if (!canPerformMutation()) return;
  if (!StorageService.hasPreRestoreSnapshot()) {
    showAppToast('No pre-restore snapshot available');
    return;
  }
  const ok = StorageService.rollbackPreRestore();
  if (ok) {
    renderAll();
    renderMoreList();
    updateDiagnosticsReadout();
    await StorageService.saveData(appData, { forceOverwrite: true });
    showAppToast('Rolled back to state before last restore');
  } else {
    showAppToast('Rollback failed');
  }
});

/* ============================================================================
   15. THEME MANAGEMENT, FUN EDITION MODAL & GOOGLE DRIVE SYNC
   ============================================================================ */
function applyTheme(theme, persist = true) {
  const isDark = theme === 'dark';
  const statusBg = isDark ? '#0B0C0E' : '#FFF7E8';
  if (isDark) {
    document.documentElement.setAttribute('data-theme', 'dark');
    if (themeToggleBtn) themeToggleBtn.textContent = 'Light Mode';
  } else {
    document.documentElement.removeAttribute('data-theme');
    if (themeToggleBtn) themeToggleBtn.textContent = 'Dark Mode';
  }

  if (mobileThemeText) mobileThemeText.textContent = isDark ? 'Light' : 'Dark';
  setSvgIcon(mobileThemeIcon, isDark ? 'sun' : 'moon');
  if (mobileThemeBtn) mobileThemeBtn.classList.toggle('is-active', isDark);

  const metaLight = document.getElementById('metaThemeLight');
  const metaDark = document.getElementById('metaThemeDark');
  if (metaLight) metaLight.setAttribute('content', statusBg);
  if (metaDark) metaDark.setAttribute('content', statusBg);
  if (persist) {
    safeSetItem(StorageService.THEME_KEY, isDark ? 'dark' : 'light');
  }
  renderMoreList();
}

function handleToggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

onEl(themeToggleBtn, 'click', handleToggleTheme);
onEl(mobileThemeBtn, 'click', handleToggleTheme);

function openFunEditionWarning() {
  if (!funEditionModal) return;
  openModalWithFocus(funEditionModal, cancelFunEditionBtn);
}

onEl(openFunEditionBtn, 'click', openFunEditionWarning);
onEl(closeFunEditionBtn, 'click', () => closeModal(funEditionModal));
onEl(cancelFunEditionBtn, 'click', () => closeModal(funEditionModal));
onEl(confirmFunEditionBtn, 'click', () => {
  closeModal(funEditionModal);
  window.open(AppConfig.FUN_EDITION_URL, '_blank', 'noopener,noreferrer');
});

async function triggerDriveSync(promptMode = 'consent') {
  if (!canTriggerSync()) return;

  if (AppConfig.DRIVE_TEST_MODE_GUARD) {
    showAppToast('Drive sync paused in test mode. Use Backup JSON or CSV.');
    return;
  }

  try {
    updateSyncUI('Connecting Drive...', 'syncing');
    await StorageService.requestToken(promptMode);
    await StorageService.findOrCreateDriveFile(appData);

    const cloudData = await StorageService.readDriveData();
    if (cloudData) {
      appData = StorageService.mergeSnapshots(appData, cloudData, { preferOrder: 'base' });
    }

    StorageService.saveLocal(appData);
    await StorageService.writeDriveData(appData);
    updateSyncUI('Device + Drive Synced', 'connected');
    renderAll();
    showAppToast('Google Drive synced');
  } catch (err) {
    Diagnostics.recordError('DriveSync', err);
    updateSyncUI('Saved on Device (Drive cancelled)', 'error');
  }
}

function handleDriveSyncClick() {
  triggerDriveSync(StorageService.accessToken ? '' : 'consent');
}

onEl(driveAuthBtn, 'click', handleDriveSyncClick);
onEl(mobileDriveBtn, 'click', handleDriveSyncClick);

/* ============================================================================
   16. BUDGET HEALTH & SMART MONTHLY PROMPT
   ============================================================================ */
function getMonthHealthStatus(metrics) {
  if (metrics.totalAvailablePool > 0) {
    const leftPct = (metrics.remainingBalance / metrics.totalAvailablePool) * 100;
    if (leftPct > 50) return 'green';
    if (leftPct >= 20) return 'yellow';
    return 'red';
  }
  if (metrics.remainingBalance < 0) return 'red';
  return 'green';
}

let promptTargetMonth = activeMonth;

function getSavedReminder() {
  try {
    const raw = safeGetItem(StorageService.BUDGET_REMINDER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clearSavedReminder() {
  safeRemoveItem(StorageService.BUDGET_REMINDER_KEY);
  renderReminderChip();
}

function renderReminderChip() {
  if (!budgetReminderChip || !budgetReminderText) return;
  const reminder = getSavedReminder();
  if (reminder && reminder.month === activeMonth && isValidIsoDate(reminder.remindOn)) {
    budgetReminderText.textContent = `Reminder: ${formatDateReadable(reminder.remindOn)}`;
    budgetReminderChip.classList.remove('hidden');
  } else {
    budgetReminderChip.classList.add('hidden');
  }
}

onEl(deleteReminderBtn, 'click', clearSavedReminder);

function updatePromptRecurringTotal() {
  if (!promptRecurringChecklist || !promptRecurringTotal) return;
  const checkedBoxes = Array.from(
    promptRecurringChecklist.querySelectorAll('input[type="checkbox"]:checked')
  );
  const sumPaise = checkedBoxes.reduce((acc, cb) => acc + toPaise(cb.dataset.amount || 0), 0);
  promptRecurringTotal.textContent = `Selected: ${formatINR(fromPaise(sumPaise))}`;
}

function renderPromptRecurringChecklist() {
  if (!promptRecurringBox || !promptRecurringChecklist) return;
  const bills = appData.recurring || [];
  if (bills.length === 0) {
    promptRecurringBox.classList.add('hidden');
    if (applyRecurringOnlyBtn) applyRecurringOnlyBtn.classList.add('hidden');
    return;
  }

  promptRecurringBox.classList.remove('hidden');
  if (applyRecurringOnlyBtn) applyRecurringOnlyBtn.classList.remove('hidden');
  clearEl(promptRecurringChecklist);

  bills.forEach((b) => {
    const meta = MODE_META[b.mode] || MODE_META.Cash;
    const title = b.note ? `${b.note} (${b.category})` : b.category;

    const item = createEl('label', { cls: 'recurring-check-item' }, [
      createEl('span', { cls: 'recurring-check-left' }, [
        createEl('input', {
          type: 'checkbox',
          checked: true,
          dataset: { recId: b.id, amount: b.amount }
        }),
        createEl('span', {}, [
          createEl('strong', { text: title }),
          ' • ',
          createEl('span', { cls: 'muted-text', text: meta.label })
        ])
      ]),
      createEl('strong', { text: formatINR(b.amount) })
    ]);
    promptRecurringChecklist.appendChild(item);
  });

  updatePromptRecurringTotal();
}

onEl(promptRecurringChecklist, 'change', updatePromptRecurringTotal);

function applyCheckedRecurringBills(targetYm) {
  if (!promptRecurringChecklist || !promptRecurringBox || promptRecurringBox.classList.contains('hidden')) {
    return 0;
  }
  const checkedIds = new Set(
    Array.from(promptRecurringChecklist.querySelectorAll('input[type="checkbox"]:checked')).map(
      (cb) => normalizeId(cb.dataset.recId)
    )
  );
  if (checkedIds.size === 0) return 0;

  const todayIso = getTodayISO();
  const billDate = targetYm === todayIso.slice(0, 7) ? todayIso : `${targetYm}-01`;
  let addedCount = 0;

  (appData.recurring || []).forEach((bill) => {
    if (!checkedIds.has(normalizeId(bill.id))) return;
    const nowDt = new Date();
    appData.expenses.unshift({
      id: generateNumericId(),
      amount: roundMoney(bill.amount),
      category: bill.category,
      mode: bill.mode,
      date: billDate,
      time: formatTime12Hour(nowDt),
      timestamp: nowDt.getTime(),
      note: sanitizeText(bill.note || 'Monthly Fixed Bill', 60),
      updatedAt: nowDt.getTime()
    });
    addedCount++;
  });

  if (addedCount > 0) {
    safeSetItem(StorageService.RECURRING_PROMPTED_KEY, targetYm);
  }
  return addedCount;
}

const dismissedWalletNudgeMonths = new Set();
let lastKnownPrevBudgetAmount = 0;

function getPreviousConfiguredBudget(targetMonth) {
  const prevYm = AnalyticsEngine.getPreviousMonthYm(targetMonth);
  const prevDirect = Number((appData.budgets && appData.budgets[prevYm]) || 0);
  if (prevDirect > 0) return { ym: prevYm, amount: prevDirect };

  const earlierMonths = Object.keys(appData.budgets || {})
    .filter((ym) => ym < targetMonth && Number(appData.budgets[ym]) > 0)
    .sort();
  if (earlierMonths.length > 0) {
    const latestYm = earlierMonths[earlierMonths.length - 1];
    return { ym: latestYm, amount: Number(appData.budgets[latestYm]) };
  }
  return null;
}

onEl(copyPrevBudgetBtn, 'click', () => {
  if (lastKnownPrevBudgetAmount > 0 && promptBudgetAmount) {
    promptBudgetAmount.value = lastKnownPrevBudgetAmount;
    promptBudgetAmount.focus();
    promptBudgetAmount.select();
  }
});

onEl(walletNudgeSetBtn, 'click', () => {
  openBudgetPrompt(
    activeMonth,
    `Set your ${formatMonthLabel(activeMonth)} monthly allowance or copy your previous month's budget.`
  );
});

onEl(dismissWalletNudgeBtn, 'click', () => {
  dismissedWalletNudgeMonths.add(activeMonth);
  if (walletBudgetNudge) walletBudgetNudge.classList.add('hidden');
});

function openBudgetPrompt(targetMonth, reasonText, pendingEntry = null, showDateImmediately = false) {
  if (!budgetPromptModal) return;
  pendingExpenseEntry = pendingEntry;
  promptTargetMonth = targetMonth;
  const label = formatMonthLabel(targetMonth);
  const hasBudget = (Number(appData.budgets[targetMonth]) || 0) > 0;

  if (budgetPromptTitle) {
    budgetPromptTitle.textContent = hasBudget ? `${label} Monthly Fixed Bills` : `Set ${label} Budget`;
  }
  if (budgetPromptMessage) budgetPromptMessage.textContent = reasonText;
  if (promptBudgetAmount) promptBudgetAmount.value = '';

  const prevBudgetInfo = !hasBudget ? getPreviousConfiguredBudget(targetMonth) : null;
  if (copyPrevBudgetRow && copyPrevBudgetBtn) {
    if (prevBudgetInfo && prevBudgetInfo.amount > 0) {
      lastKnownPrevBudgetAmount = prevBudgetInfo.amount;
      copyPrevBudgetBtn.textContent = `Same as ${formatMonthLabel(prevBudgetInfo.ym)}: ${formatINR(prevBudgetInfo.amount)}`;
      copyPrevBudgetRow.classList.remove('hidden');
    } else {
      lastKnownPrevBudgetAmount = 0;
      copyPrevBudgetRow.classList.add('hidden');
    }
  }

  const today = getTodayISO();
  const existingReminder = getSavedReminder();
  if (budgetReminderDate) {
    budgetReminderDate.min = today;
    budgetReminderDate.value =
      existingReminder && existingReminder.month === targetMonth && existingReminder.remindOn >= today
        ? existingReminder.remindOn
        : today;
  }

  if (reminderDateBox) reminderDateBox.classList.toggle('hidden', !showDateImmediately);
  if (showDateImmediately && promptRecurringBox) {
    promptRecurringBox.classList.add('hidden');
  } else {
    renderPromptRecurringChecklist();
  }

  openModalWithFocus(budgetPromptModal, showDateImmediately ? budgetReminderDate : promptBudgetAmount);
}

function checkMonthlyBudgetPrompt() {
  const today = getTodayISO();
  const currentYm = today.slice(0, 7);
  const hasCurrentBudget = (Number(appData.budgets[currentYm]) || 0) > 0;
  if (hasCurrentBudget) return;

  const savedReminder = getSavedReminder();
  if (savedReminder && savedReminder.month === currentYm && isValidIsoDate(savedReminder.remindOn)) {
    if (today >= savedReminder.remindOn) {
      openBudgetPrompt(
        currentYm,
        `Reminder: You scheduled ${formatDateReadable(savedReminder.remindOn)} to add your ${formatMonthLabel(currentYm)} budget.`
      );
    }
  }
}

async function finalizePendingExpense(recurringCountAdded = 0) {
  if (!pendingExpenseEntry) return;
  const entry = pendingExpenseEntry;
  pendingExpenseEntry = null;

  appData.expenses.unshift(entry);
  const entryMonth = entry.date.slice(0, 7);
  if (entryMonth !== activeMonth) {
    activeMonth = entryMonth;
    if (activeMonthInput) activeMonthInput.value = activeMonth;
  }
  if (amountInput) amountInput.value = '';
  if (noteInput) noteInput.value = '';
  setLentDrawerOpen(false, true);
  closeAmountAssistBar();
  setCategoryPickerOpen(false);
  renderAll({ soundCue: 'deducted', targetYm: entryMonth });
  await StorageService.saveData(appData);
  if (recurringCountAdded > 0) {
    showAppToast(
      `Added expense + ${recurringCountAdded} recurring ${recurringCountAdded === 1 ? 'bill' : 'bills'}`
    );
  }
}

bindSingleTapAction(savePromptBudgetBtn, 'budgetPrompt:save', async () => {
  if (!canPerformMutation()) return;
  const val = parseStrictAmount(promptBudgetAmount ? promptBudgetAmount.value : '');
  if (val === null) {
    if (promptBudgetAmount) promptBudgetAmount.focus();
    showAppToast('Enter a valid amount between ₹0.01 and ₹10,00,00,000');
    return;
  }

  const targetMonth = pendingExpenseEntry ? pendingExpenseEntry.date.slice(0, 7) : promptTargetMonth;
  const nextTotal = fromPaise(toPaise(appData.budgets[targetMonth] || 0) + toPaise(val));

  if (nextTotal > AppConfig.MAX_AMOUNT) {
    if (promptBudgetAmount) promptBudgetAmount.focus();
    showAppToast('Total monthly budget cannot exceed ₹10,00,00,000');
    return;
  }

  appData.budgets[targetMonth] = nextTotal;
  appData.budgetUpdatedAt[targetMonth] = Date.now();
  clearSavedReminder();

  const billsAdded = applyCheckedRecurringBills(targetMonth);
  if (targetMonth !== activeMonth) {
    activeMonth = targetMonth;
    if (activeMonthInput) activeMonthInput.value = activeMonth;
  }

  closeModal(budgetPromptModal);
  const hasPending = Boolean(pendingExpenseEntry);
  renderAll({ soundCue: hasPending ? null : 'added', targetYm: targetMonth });
  await StorageService.saveData(appData);
  if (!hasPending && billsAdded > 0) {
    showAppToast(`Budget saved + ${billsAdded} recurring ${billsAdded === 1 ? 'bill' : 'bills'} added`);
  }
  await finalizePendingExpense(billsAdded);
});

bindSingleTapAction(applyRecurringOnlyBtn, 'budgetPrompt:recOnly', async () => {
  if (!canPerformMutation()) return;
  const targetMonth = pendingExpenseEntry ? pendingExpenseEntry.date.slice(0, 7) : promptTargetMonth;
  const billsAdded = applyCheckedRecurringBills(targetMonth);
  if (billsAdded === 0) {
    showAppToast('Select at least one recurring bill first');
    return;
  }
  if (targetMonth !== activeMonth) {
    activeMonth = targetMonth;
    if (activeMonthInput) activeMonthInput.value = activeMonth;
  }
  closeModal(budgetPromptModal);
  const hasPending = Boolean(pendingExpenseEntry);
  renderAll({ soundCue: hasPending ? null : 'deducted', targetYm: targetMonth });
  await StorageService.saveData(appData);
  if (!hasPending) {
    showAppToast(`Added ${billsAdded} recurring ${billsAdded === 1 ? 'bill' : 'bills'}`);
  }
  await finalizePendingExpense(billsAdded);
});

bindSingleTapAction(notNowBudgetBtn, 'budgetPrompt:notNow', () => {
  if (reminderDateBox) reminderDateBox.classList.remove('hidden');
  if (budgetReminderDate) budgetReminderDate.focus();
});

bindSingleTapAction(confirmReminderBtn, 'budgetPrompt:remind', async () => {
  if (!canPerformMutation()) return;
  const chosenDate = budgetReminderDate ? budgetReminderDate.value : '';
  if (!isValidIsoDate(chosenDate)) {
    if (budgetReminderDate) budgetReminderDate.focus();
    return;
  }

  const targetMonth = pendingExpenseEntry ? pendingExpenseEntry.date.slice(0, 7) : promptTargetMonth;
  safeSetItem(
    StorageService.BUDGET_REMINDER_KEY,
    JSON.stringify({ month: targetMonth, remindOn: chosenDate })
  );

  closeModal(budgetPromptModal);
  renderReminderChip();
  await finalizePendingExpense(0);
});

onEl(promptBudgetAmount, 'keydown', (e) => {
  if (e.key === 'Enter' && savePromptBudgetBtn) {
    e.preventDefault();
    savePromptBudgetBtn.click();
  }
});

onEl(budgetReminderDate, 'keydown', (e) => {
  if (e.key === 'Enter' && confirmReminderBtn) {
    e.preventDefault();
    confirmReminderBtn.click();
  }
});

onEl(budgetForm, 'submit', (e) => {
  e.preventDefault();
  if (addFundsBtn) addFundsBtn.click();
});

onEl(budgetInput, 'keydown', (e) => {
  if (e.key === 'Enter' && addFundsBtn) {
    e.preventDefault();
    addFundsBtn.click();
  }
});

/* ============================================================================
   17. MODAL FOCUS TRAP, ESCAPE KEY & CSP-SAFE KEYBOARD SCROLL
   ============================================================================ */
let lastFocusedBeforeModal = null;

function getVisibleModal() {
  const modals = [
    typeof sharedReceiptModal !== 'undefined' ? sharedReceiptModal : null,
    typeof smsParserModal !== 'undefined' ? smsParserModal : null,
    editTxModal,
    categoryCapsModal,
    planCapsHubModal,
    backupHubModal,
    funEditionModal,
    recurringModal,
    shortcutsModal,
    budgetPromptModal,
    welcomeModal
  ].filter(Boolean);
  return modals.find((m) => !m.classList.contains('hidden')) || null;
}

function openModalWithFocus(modalEl, initialFocusEl = null) {
  if (!modalEl) return;
  const wasHidden = modalEl.classList.contains('hidden');
  lastFocusedBeforeModal = document.activeElement;
  modalEl.classList.remove('hidden');
  if (wasHidden && modalEl.id) {
    pushModalHistoryState(modalEl.id);
  }
  setTimeout(() => {
    if (initialFocusEl && typeof initialFocusEl.focus === 'function') {
      initialFocusEl.focus();
      if (typeof initialFocusEl.select === 'function') initialFocusEl.select();
    } else {
      const focusables = modalEl.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length > 0) focusables[0].focus();
    }
  }, 40);
}

function closeModal(modalEl) {
  if (!modalEl || modalEl.classList.contains('hidden')) return;
  modalEl.classList.add('hidden');
  modalEl.classList.remove('kb-active');
  if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
    lastFocusedBeforeModal.focus();
    lastFocusedBeforeModal = null;
  }
}

function syncModalKeyboardLayout() {
  const activeModal = getVisibleModal();
  if (!activeModal) return;
  const activeEl = document.activeElement;
  const isFieldInModal =
    activeEl &&
    activeModal.contains(activeEl) &&
    (activeEl.tagName === 'INPUT' || activeEl.tagName === 'SELECT' || activeEl.tagName === 'TEXTAREA');

  activeModal.classList.toggle('kb-active', Boolean(isFieldInModal));

  if (isFieldInModal && typeof activeEl.scrollIntoView === 'function') {
    activeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

document.addEventListener('focusin', (e) => {
  if (e.target && e.target.closest && e.target.closest('.modal-backdrop')) {
    syncModalKeyboardLayout();
    setTimeout(syncModalKeyboardLayout, 200);
  }
});

document.addEventListener('focusout', () => {
  setTimeout(syncModalKeyboardLayout, 60);
});

document.addEventListener('keydown', (e) => {
  const activeModal = getVisibleModal();
  if (!activeModal) return;

  if (e.key === 'Escape') {
    e.preventDefault();
    if (typeof sharedReceiptModal !== 'undefined' && activeModal === sharedReceiptModal) closeSharedReceiptModal();
    else if (typeof smsParserModal !== 'undefined' && activeModal === smsParserModal) closeSmsParserModal();
    else if (activeModal === shortcutsModal) closeShortcutsModal(false);
    else if (activeModal === recurringModal) closeRecurringModal(false);
    else if (activeModal === backupHubModal) closeBackupHubModal(false);
    else if (activeModal === editTxModal) closeEditTransactionModal();
    else closeModal(activeModal);
    return;
  }

  if (e.key === 'Tab') {
    const focusables = Array.from(
      activeModal.querySelectorAll(
        'button:not([disabled]):not(.hidden), input:not([disabled]):not(.hidden), select:not([disabled]):not(.hidden), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => el.offsetParent !== null);

    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
});

/* ============================================================================
   18. UI INTERACTIONS: PILLS, BUDGET DRAWER, DIAGNOSTICS & EXPENSE CRUD
   ============================================================================ */
onEl(paymentModeGroup, 'click', (e) => {
  const btn = e.target.closest('.pill');
  if (!btn || !paymentModeGroup) return;
  paymentModeGroup.querySelectorAll('.pill').forEach((p) => p.classList.remove('active'));
  btn.classList.add('active');
  selectedMode = btn.dataset.mode;
  if (upiSubGroup) upiSubGroup.classList.toggle('hidden', selectedMode !== 'UPI');
});

onEl(upiTypeGroup, 'click', (e) => {
  const btn = e.target.closest('.pill');
  if (!btn || !upiTypeGroup) return;
  upiTypeGroup.querySelectorAll('.pill').forEach((p) => p.classList.remove('active'));
  btn.classList.add('active');
  selectedUpiType = btn.dataset.upi;
});

function setLentDrawerOpen(isOpen, clearInputs = false) {
  isLentMode = Boolean(isOpen);
  if (lentToggleBtn) {
    lentToggleBtn.classList.toggle('is-active', isLentMode);
    lentToggleBtn.setAttribute('aria-pressed', isLentMode ? 'true' : 'false');
    lentToggleBtn.setAttribute('aria-expanded', isLentMode ? 'true' : 'false');
  }
  if (lentDrawer) {
    lentDrawer.classList.toggle('hidden', !isLentMode);
    lentDrawer.setAttribute('aria-hidden', isLentMode ? 'false' : 'true');
  }
  if (clearInputs) {
    if (lentToInput) lentToInput.value = '';
    if (lentAmountInput) lentAmountInput.value = '';
  }
  updateSafeSpendPreview();
}

onEl(lentToggleBtn, 'click', () => {
  const nextOpen = !isLentMode;
  setLentDrawerOpen(nextOpen, false);
  if (nextOpen) {
    scrollAddExpenseIntoView({ preferSubmitRow: true, delayMs: 140 });
  }
});

onEl(lentAmountInput, 'input', updateSafeSpendPreview);

onEl(underLimitStreakPill, 'click', () => {
  if (!currentStreakInfo || currentStreakInfo.streak < 1) return;
  const days = currentStreakInfo.streak;
  const limitRounded = Math.round(fromPaise(currentStreakInfo.dailyLimitPaise));
  showAppToast(
    `${days} consecutive ${days === 1 ? 'day' : 'days'} within your ${formatINR(limitRounded)} daily limit`,
    null,
    3400
  );
});

onEl(pendingLentFilterBtn, 'click', () => {
  pendingLentFilterActive = !pendingLentFilterActive;
  txVisibleLimit = AppConfig.RENDER_BATCH_SIZE;
  renderTransactions();
});

onEl(activeMonthInput, 'change', (e) => {
  if (e.target.value && isValidIsoMonth(e.target.value)) {
    activeMonth = e.target.value;
    txVisibleLimit = AppConfig.RENDER_BATCH_SIZE;
    renderAll();
  }
});

onEl(monthCalendarBox, 'click', () => {
  if (!activeMonthInput) return;
  if (typeof activeMonthInput.showPicker === 'function') {
    try {
      activeMonthInput.showPicker();
    } catch {
      activeMonthInput.focus();
    }
  } else {
    activeMonthInput.focus();
  }
});

function updateDiagnosticsReadout() {
  if (!diagnosticReadout) return;
  const storageText = Diagnostics.getStorageSummary();
  const savedText = Diagnostics.lastSavedAt || 'Session active';
  diagnosticReadout.textContent =
    `Schema: v${AppConfig.SCHEMA_VERSION} | Storage: ${storageText} | ` +
    `Cache: ${Diagnostics.swStatus} | Self-Tests: ${Diagnostics.selfTestStatus} | ` +
    `Last Write: ${savedText} | Errors: ${Diagnostics.lastError}`;
  if (rollbackRestoreBtn) {
    rollbackRestoreBtn.classList.toggle('hidden', !StorageService.hasPreRestoreSnapshot());
  }
}

onEl(closeWelcomeBtn, 'click', () => {
  safeSetItem(StorageService.WELCOME_SEEN_KEY, 'true');
  closeModal(welcomeModal);
  checkMonthlyBudgetPrompt();
});

onEl(openGuideBtn, 'click', () => {
  updateDiagnosticsReadout();
  openModalWithFocus(welcomeModal, closeWelcomeBtn);
});

const showDailyLimitToast = () => showAppToast(currentDailyFormulaText, null, 3800);
onEl(dailyAllowanceSub, 'click', showDailyLimitToast);
onEl(walletTodayLimitBtn, 'click', showDailyLimitToast);

onEl(editBudgetBtn, 'click', () => {
  if (!budgetDrawer) return;
  if (budgetDrawerTitle) {
    budgetDrawerTitle.textContent = `Manage ${formatMonthLabel(activeMonth)} Budget (₹)`;
  }
  if (budgetInput) budgetInput.value = '';
  budgetDrawer.classList.toggle('hidden');
  if (!budgetDrawer.classList.contains('hidden')) {
    pushModalHistoryState('budgetDrawer');
  }
  if (!budgetDrawer.classList.contains('hidden') && budgetInput) {
    budgetInput.focus();
    budgetInput.select();
    setTimeout(() => {
      budgetDrawer.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
  }
});

let addExpenseScrollTimer = null;
let baselineViewportHeight = window.visualViewport
  ? window.visualViewport.height
  : window.innerHeight;

function isHomeFormInputActive() {
  const activeEl = document.activeElement;
  if (!activeEl || !expenseForm) return false;
  return (
    expenseForm.contains(activeEl) &&
    (activeEl.tagName === 'INPUT' ||
      activeEl.tagName === 'SELECT' ||
      activeEl.tagName === 'TEXTAREA')
  );
}

function scrollAddExpenseIntoView(options = {}) {
  if (!formCard || window.innerWidth > 640) return;
  if (typeof getCurrentTab === 'function' && getCurrentTab() !== 'home') return;
  const { preferSubmitRow = false, delayMs = 160 } = options;

  clearTimeout(addExpenseScrollTimer);
  addExpenseScrollTimer = setTimeout(() => {
    if (!formCard || formCard.offsetParent === null) return;
    const vv = window.visualViewport;
    const visibleHeight = vv ? vv.height : window.innerHeight;
    const keyboardActive =
      document.body.classList.contains('mtab-kb-open') ||
      document.body.classList.contains('kb-viewport-shrunk');
    const bottomReserve = keyboardActive ? 18 : 88;
    const safeBottom = visibleHeight - bottomReserve;
    const safeTop = 12;

    const ctaEl = formSubmitRow || formCard;
    const ctaRect = ctaEl.getBoundingClientRect();
    const activeEl = document.activeElement;
    const anchorEl =
      !preferSubmitRow && activeEl && expenseForm && expenseForm.contains(activeEl)
        ? activeEl
        : formCard;
    const anchorRect = anchorEl.getBoundingClientRect();

    if (ctaRect.bottom > safeBottom) {
      const neededDown = Math.ceil(ctaRect.bottom - safeBottom);
      const maxDownWithoutHidingAnchor = Math.max(0, Math.floor(anchorRect.top - safeTop));
      const delta = preferSubmitRow
        ? neededDown
        : Math.min(neededDown, Math.max(maxDownWithoutHidingAnchor, 0));

      if (delta > 4) {
        window.scrollBy({ top: delta, behavior: 'smooth' });
        return;
      }
    }

    if (anchorRect.top < safeTop) {
      window.scrollBy({ top: Math.floor(anchorRect.top - safeTop), behavior: 'smooth' });
      return;
    }

    if (!preferSubmitRow && ctaRect.bottom > visibleHeight) {
      ctaEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, delayMs);
}

function syncVisualViewportKeyboard() {
  if (window.innerWidth > 640) {
    document.body.classList.remove('kb-viewport-shrunk');
    return;
  }

  const vv = window.visualViewport;
  const currentHeight = vv ? vv.height : window.innerHeight;
  const keyboardFocused =
    typeof isKeyboardField === 'function' && isKeyboardField(document.activeElement);

  if (!keyboardFocused && currentHeight > baselineViewportHeight) {
    baselineViewportHeight = currentHeight;
  }

  const referenceHeight = Math.max(window.innerHeight || 0, baselineViewportHeight || 0);
  const heightDrop = referenceHeight - currentHeight;
  const isShrunk = Boolean(vv && heightDrop > 110);

  document.body.classList.toggle('kb-viewport-shrunk', isShrunk);

  if (getVisibleModal()) {
    syncModalKeyboardLayout();
    return;
  }

  if (isShrunk && isHomeFormInputActive()) {
    scrollAddExpenseIntoView({ preferSubmitRow: false, delayMs: 80 });
  }
}

onEl(amountInput, 'focus', () => scrollAddExpenseIntoView({ preferSubmitRow: false, delayMs: 180 }));
onEl(dateInput, 'focus', () => scrollAddExpenseIntoView({ preferSubmitRow: false, delayMs: 180 }));
onEl(noteInput, 'focus', () => scrollAddExpenseIntoView({ preferSubmitRow: false, delayMs: 180 }));
onEl(expenseForm, 'focusin', (e) => {
  const target = e.target;
  if (!target || (target.tagName !== 'INPUT' && target.tagName !== 'SELECT' && target.tagName !== 'TEXTAREA')) {
    return;
  }
  scrollAddExpenseIntoView({ preferSubmitRow: false, delayMs: 180 });
});

if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', syncVisualViewportKeyboard);
}
window.addEventListener('orientationchange', () => {
  setTimeout(() => {
    baselineViewportHeight = window.visualViewport
      ? window.visualViewport.height
      : window.innerHeight;
    syncVisualViewportKeyboard();
  }, 250);
});

onEl(scheduleReminderDrawerBtn, 'click', () => {
  if (budgetDrawer) budgetDrawer.classList.add('hidden');
  openBudgetPrompt(
    activeMonth,
    `Pick a reminder date for your ${formatMonthLabel(activeMonth)} budget:`,
    null,
    true
  );
});

bindSingleTapAction(cancelBudgetBtn, 'budgetDrawer:cancel', () => {
  if (budgetDrawer) budgetDrawer.classList.add('hidden');
});

bindSingleTapAction(addFundsBtn, 'budgetDrawer:add', async () => {
  if (!canPerformMutation()) return;
  const val = parseStrictAmount(budgetInput ? budgetInput.value : '');
  if (val === null) {
    if (budgetInput) budgetInput.focus();
    showAppToast('Enter a valid amount between ₹0.01 and ₹10,00,00,000');
    return;
  }

  const nextTotal = fromPaise(toPaise(appData.budgets[activeMonth] || 0) + toPaise(val));
  if (nextTotal > AppConfig.MAX_AMOUNT) {
    if (budgetInput) budgetInput.focus();
    showAppToast('Total monthly budget cannot exceed ₹10,00,00,000');
    return;
  }

  appData.budgets[activeMonth] = nextTotal;
  appData.budgetUpdatedAt[activeMonth] = Date.now();
  clearSavedReminder();
  if (budgetDrawer) budgetDrawer.classList.add('hidden');
  renderAll({ soundCue: 'added', targetYm: activeMonth });
  await StorageService.saveData(appData);
});

bindSingleTapAction(replaceBudgetBtn, 'budgetDrawer:replace', async () => {
  if (!canPerformMutation()) return;
  const val = parseStrictAmount(budgetInput ? budgetInput.value : '');
  if (val === null) {
    if (budgetInput) budgetInput.focus();
    showAppToast('Enter a valid amount between ₹0.01 and ₹10,00,00,000');
    return;
  }
  const prevVal = Number(appData.budgets[activeMonth] || 0);
  appData.budgets[activeMonth] = val;
  appData.budgetUpdatedAt[activeMonth] = Date.now();
  clearSavedReminder();
  if (budgetDrawer) budgetDrawer.classList.add('hidden');
  renderAll({ soundCue: val > prevVal ? 'added' : null, targetYm: activeMonth });
  await StorageService.saveData(appData);
});

onEl(resetBudgetBtn, 'click', async () => {
  if (!canPerformMutation()) return;
  const confirmed = confirm(
    `Reset ${formatMonthLabel(activeMonth)} budget to ₹0? Recorded expenses will remain intact.`
  );
  if (!confirmed) return;
  delete appData.budgets[activeMonth];
  appData.budgetUpdatedAt[activeMonth] = Date.now();
  if (budgetDrawer) budgetDrawer.classList.add('hidden');
  renderAll();
  await StorageService.saveData(appData);
});

const submitExpenseBtnEl = expenseForm ? expenseForm.querySelector('.submit-expense-btn') : null;
bindSingleTapAction(submitExpenseBtnEl, 'form:submitExpense', () => {
  if (!expenseForm) return;
  if (typeof expenseForm.requestSubmit === 'function') {
    expenseForm.requestSubmit();
  } else {
    expenseForm.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  }
});

onEl(expenseForm, 'submit', async (e) => {
  e.preventDefault();
  if (!canPerformMutation()) return;

  const amount = parseStrictAmount(amountInput ? amountInput.value : '');
  if (amount === null) {
    if (amountInput) amountInput.focus();
    showAppToast('Enter a valid amount between ₹0.01 and ₹10,00,00,000');
    return;
  }

  const entryDate = dateInput ? dateInput.value : '';
  if (!isValidIsoDate(entryDate)) {
    if (dateInput) dateInput.focus();
    showAppToast('Please select a valid date (2000–2099)');
    return;
  }

  const mode = selectedMode === 'Cash' ? 'Cash' : selectedUpiType;
  const category =
    categoryInput && VALID_CATEGORIES.has(categoryInput.value) ? categoryInput.value : 'Other';

  let lentPayload = null;
  if (isLentMode) {
    const rawLentVal = lentAmountInput ? lentAmountInput.value.trim() : '';
    let lentAmt = amount;
    if (rawLentVal) {
      const parsedLent = parseStrictAmount(rawLentVal);
      if (parsedLent === null || toPaise(parsedLent) > toPaise(amount)) {
        if (lentAmountInput) lentAmountInput.focus();
        showAppToast('Lent amount must be between ₹0.01 and the total amount');
        return;
      }
      lentAmt = parsedLent;
    }
    lentPayload = {
      isLent: true,
      lentAmount: lentAmt,
      lentTo: sanitizeText(lentToInput ? lentToInput.value : '', 40),
      settled: false,
      settledAt: null
    };
  }

  const nowDt = new Date();
  const entry = {
    id: generateNumericId(),
    amount,
    category,
    mode,
    date: entryDate,
    time: formatTime12Hour(nowDt),
    timestamp: nowDt.getTime(),
    note: sanitizeText(noteInput ? noteInput.value : '', 60),
    updatedAt: nowDt.getTime(),
    ...(lentPayload || {})
  };

  const entryMonth = entryDate.slice(0, 7);
  const hasMonthBudget = (Number(appData.budgets[entryMonth]) || 0) > 0;
  const reminder = getSavedReminder();
  const hasDeferredThisMonth = reminder && reminder.month === entryMonth;

  if (!hasMonthBudget && !hasDeferredThisMonth) {
    openBudgetPrompt(
      entryMonth,
      `No budget set for ${formatMonthLabel(entryMonth)} yet. Add your monthly budget before recording ${formatINR(amount)}?`,
      entry
    );
    return;
  }

  appData.expenses.unshift(entry);
  if (entryMonth !== activeMonth) {
    activeMonth = entryMonth;
    if (activeMonthInput) activeMonthInput.value = activeMonth;
  }

  if (amountInput) amountInput.value = '';
  if (noteInput) noteInput.value = '';
  setLentDrawerOpen(false, true);
  closeAmountAssistBar();
  setCategoryPickerOpen(false);
  renderAll({ soundCue: 'deducted', targetYm: entryMonth });
  await StorageService.saveData(appData);
});

async function deleteExpenseById(id, silent = false) {
  const numId = normalizeId(id);
  if (!numId) return;
  const deletedTx = appData.expenses.find((item) => normalizeId(item.id) === numId);
  if (!deletedTx) return;

  appData.expenses = appData.expenses.filter((item) => normalizeId(item.id) !== numId);
  recordTombstone(numId);
  renderAll();
  await StorageService.saveData(appData);

  if (!silent) {
    showAppToast(`Deleted ${formatINR(deletedTx.amount)} — Undo`, async () => {
      const revivedAt = getReviveTimestamp(deletedTx.id);
      removeTombstonesForIds([deletedTx.id]);
      appData.expenses.unshift({ ...deletedTx, updatedAt: revivedAt });
      appData.expenses.sort(compareTransactionsDesc);
      renderAll();
      await StorageService.saveData(appData);
      showAppToast('Entry restored');
    });
  }
}

async function setLentSettledState(id, nextSettled, showUndoToast = true) {
  if (!canPerformMutation()) return;
  const numId = normalizeId(id);
  if (!numId) return;
  const idx = appData.expenses.findIndex((item) => normalizeId(item.id) === numId);
  if (idx === -1) return;

  const tx = appData.expenses[idx];
  if (!tx.isLent) return;

  const lentAmt = fromPaise(getTxLentPaise(tx));
  const lentToName = sanitizeText(tx.lentTo || '', 40);
  const targetYm = tx.date.slice(0, 7);

  appData.expenses[idx] = {
    ...tx,
    settled: Boolean(nextSettled),
    settledAt: nextSettled ? Date.now() : null,
    updatedAt: Date.now()
  };

  renderAll({ targetYm });
  if (nextSettled) {
    SoundService.play('added');
  }
  await StorageService.saveData(appData);

  if (showUndoToast) {
    if (nextSettled) {
      const msg = lentToName
        ? `Settled ${formatINR(lentAmt)} from ${lentToName} — Undo`
        : `Settled ${formatINR(lentAmt)} — Undo`;
      showAppToast(msg, async () => {
        const curIdx = appData.expenses.findIndex((item) => normalizeId(item.id) === numId);
        if (curIdx === -1) return;
        appData.expenses[curIdx] = {
          ...appData.expenses[curIdx],
          settled: false,
          settledAt: null,
          updatedAt: Date.now()
        };
        renderAll({ targetYm });
        await StorageService.saveData(appData);
        showAppToast('Marked unsettled');
      });
    } else {
      showAppToast(`Marked ${formatINR(lentAmt)} pending — Undo`, async () => {
        const curIdx = appData.expenses.findIndex((item) => normalizeId(item.id) === numId);
        if (curIdx === -1) return;
        appData.expenses[curIdx] = {
          ...appData.expenses[curIdx],
          settled: true,
          settledAt: Date.now(),
          updatedAt: Date.now()
        };
        renderAll({ targetYm });
        SoundService.play('added');
        await StorageService.saveData(appData);
        showAppToast('Marked settled');
      });
    }
  }
}

function handleTransactionListClick(e) {
  const loadMoreBtn = e.target.closest('[data-load-more]');
  if (loadMoreBtn) {
    txVisibleLimit += AppConfig.RENDER_BATCH_SIZE;
    renderTransactions();
    return;
  }

  const settleBtn = e.target.closest('[data-settle-id]');
  if (settleBtn) {
    const id = normalizeId(settleBtn.dataset.settleId);
    if (id) setLentSettledState(id, true, true);
    return;
  }

  const unsettleBtn = e.target.closest('[data-unsettle-id]');
  if (unsettleBtn) {
    const id = normalizeId(unsettleBtn.dataset.unsettleId);
    if (id) setLentSettledState(id, false, true);
    return;
  }

  const editBtn = e.target.closest('[data-edit-id]');
  if (editBtn) {
    const id = normalizeId(editBtn.dataset.editId);
    if (id) openEditTransactionModal(id);
    return;
  }

  const delBtn = e.target.closest('[data-delete-id]');
  if (delBtn) {
    const id = normalizeId(delBtn.dataset.deleteId);
    if (id) deleteExpenseById(id);
  }
}

onEl(transactionList, 'click', handleTransactionListClick);
onEl(recentList, 'click', handleTransactionListClick);

function formatMetaDateReadable(iso) {
  if (typeof iso !== 'string') return '';
  const trimmed = iso.trim();
  const dtMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})(?::\d{2})?$/);
  if (dtMatch) {
    const datePart = dtMatch[1];
    const timePart = dtMatch[2];
    if (!isValidIsoDate(datePart)) return trimmed;
    const dateStr = formatDateReadable(datePart);
    const timeStr = time24To12Hour(timePart);
    return timeStr ? `${dateStr}, ${timeStr}` : dateStr;
  }
  if (!isValidIsoDate(trimmed)) return trimmed;
  return formatDateReadable(trimmed);
}

function getCsvMetaCommentLine() {
  const createdStr = formatMetaDateReadable(APP_META.created);
  const updatedStr = formatMetaDateReadable(APP_META.updated);
  return `# TrackYourRupee | Created: ${createdStr} | Updated: ${updatedStr} | Cache: ${APP_META.version}`;
}

function sanitizeCsvCell(value) {
  let str = String(value ?? '').replace(/[\r\n]+/g, ' ');
  if (/^[\t\r=+\-@]/.test(str) || /^\s+[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function downloadExpensesCsv(expensesSubset, fileLabel) {
  if (!expensesSubset || expensesSubset.length === 0) {
    showAppToast('No expenses available to export');
    return false;
  }
  const metaHeader = getCsvMetaCommentLine();
  const headers = [
    'Date',
    'Time',
    'Amount',
    'Category',
    'Payment Mode',
    'Note',
    'Lent Amount',
    'Lent To',
    'Lent Status'
  ];
  const rows = expensesSubset.map((e) => {
    const isLentTx = Boolean(e.isLent);
    const lentAmtVal = isLentTx ? String(roundMoney(fromPaise(getTxLentPaise(e)))) : '';
    const lentToName = isLentTx ? sanitizeText(e.lentTo || '', 40) : '';
    const lentStatusVal = !isLentTx ? '' : e.settled ? 'Settled' : 'Pending';
    return [
      sanitizeCsvCell(e.date || ''),
      sanitizeCsvCell(normalizeTime12Hour(e.time)),
      sanitizeCsvCell(String(roundMoney(e.amount))),
      sanitizeCsvCell(e.category || ''),
      sanitizeCsvCell(e.mode || ''),
      sanitizeCsvCell(e.note || ''),
      sanitizeCsvCell(lentAmtVal),
      sanitizeCsvCell(lentToName),
      sanitizeCsvCell(lentStatusVal)
    ];
  });

  const fileName = `TrackYourRupee_${fileLabel}.csv`;
  const csvString =
    '\uFEFF' + [metaHeader, headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, fileName);
  showAppToast(`Exported ${fileName}`);
  return true;
}

onEl(exportCsvBtn, 'click', (e) => {
  if (e.shiftKey) {
    downloadExpensesCsv(appData.expenses, 'All_Months_Backup');
    return;
  }
  const monthExpenses = AnalyticsEngine.getMonthExpenses(activeMonth);
  if (monthExpenses.length === 0) {
    showAppToast(`No expenses recorded in ${formatMonthLabel(activeMonth)}`);
    return;
  }
  downloadExpensesCsv(monthExpenses, activeMonth);
});

onEl(exportAllBackupBtn, 'click', () => {
  downloadExpensesCsv(appData.expenses, 'All_Months_Backup');
});

function syncSearchClearBtn() {
  if (!clearSearchBtn || !searchInput) return;
  clearSearchBtn.classList.toggle('hidden', searchInput.value.length === 0);
}

onEl(filterCategory, 'change', () => {
  txVisibleLimit = AppConfig.RENDER_BATCH_SIZE;
  renderTransactions();
});
onEl(filterPayment, 'change', () => {
  txVisibleLimit = AppConfig.RENDER_BATCH_SIZE;
  renderTransactions();
});
onEl(searchInput, 'input', () => {
  txVisibleLimit = AppConfig.RENDER_BATCH_SIZE;
  syncSearchClearBtn();
  renderTransactions();
});
onEl(clearSearchBtn, 'click', () => {
  if (!searchInput) return;
  searchInput.value = '';
  txVisibleLimit = AppConfig.RENDER_BATCH_SIZE;
  syncSearchClearBtn();
  renderTransactions();
  searchInput.focus();
});

/* ============================================================================
   19. SAFE DOM RENDERING ENGINE (WALLET, INSIGHTS, BREAKDOWN & HISTORY)
   ============================================================================ */
function renderAll(options = {}) {
  const { soundCue = null, targetYm = activeMonth } = options;
  AnalyticsEngine.invalidate();

  const prevStatus = previousMonthStatusByYm[targetYm];
  const currentMonthExpenses = AnalyticsEngine.getMonthExpenses(activeMonth);

  renderSummaryAndSplit(currentMonthExpenses);
  renderMoMComparison();
  renderReminderChip();
  renderCategoryBreakdown(currentMonthExpenses);
  renderRecent(currentMonthExpenses);
  renderTransactions(currentMonthExpenses);
  updateSafeSpendPreview();

  const newStatus = getMonthHealthStatus(AnalyticsEngine.calculateMonthMetrics(targetYm));
  previousMonthStatusByYm[targetYm] = newStatus;

  if (soundCue) {
    if (prevStatus && prevStatus !== newStatus && newStatus === 'red') {
      SoundService.play('red');
    } else if (prevStatus === 'green' && newStatus === 'yellow') {
      SoundService.play('orange');
    } else {
      SoundService.play(soundCue);
    }
  }
}

function renderSummaryAndSplit(monthExpenses = AnalyticsEngine.getMonthExpenses(activeMonth)) {
  const {
    metrics,
    daysLeft,
    todayIso,
    todaySpentPaise,
    dailyAllowancePaise,
    todayLeftPaise
  } = getDailyLimitMetrics(activeMonth);
  const label = formatMonthLabel(activeMonth);

  if (budgetCardLabel) budgetCardLabel.textContent = `${label} Allowance`;
  if (budgetTotal) budgetTotal.textContent = formatINR(metrics.addedThisMonth);
  if (budgetStatusSub) {
    budgetStatusSub.textContent =
      metrics.addedThisMonth > 0 ? 'Allowance added' : 'Tap "+ Budget" to set';
  }
  if (walletSpentMini) walletSpentMini.textContent = formatINR(metrics.spentThisMonth);

  if (walletBudgetNudge && walletNudgeText) {
    const showNudge =
      metrics.addedThisMonth <= 0 && !dismissedWalletNudgeMonths.has(activeMonth);
    if (showNudge) {
      walletNudgeText.textContent = `No ${label} allowance added yet — Set now`;
      walletBudgetNudge.classList.remove('hidden');
    } else {
      walletBudgetNudge.classList.add('hidden');
    }
  }

  if (remainingBalanceValue) {
    remainingBalanceValue.textContent = formatINR(metrics.remainingBalance);
    remainingBalanceValue.classList.toggle('text-danger', metrics.remainingBalance < 0);
  }

  const monthStatus = getMonthHealthStatus(metrics);
  const monthStatusWord =
    monthStatus === 'green' ? 'On track' : monthStatus === 'yellow' ? 'Careful' : 'Over';
  let barFillPct = 0;

  if (metrics.totalAvailablePool > 0) {
    const leftPct = (toPaise(metrics.remainingBalance) / toPaise(metrics.totalAvailablePool)) * 100;
    barFillPct = Math.min(100, Math.max(0, Math.round(leftPct)));
  } else if (metrics.remainingBalance < 0) {
    barFillPct = 100;
  }

  setWidthClass(budgetBarFill, barFillPct);
  setStatusClass(budgetBarFill, monthStatus);
  setStatusClass(walletModule, monthStatus);
  setStatusClass(monthCalendarBox, monthStatus);
  setStatusClass(monthStatusBadge, monthStatus);
  if (monthStatusBadge) monthStatusBadge.textContent = monthStatusWord;

  if (remainingBalanceSub) {
    if (metrics.rolloverIn > 0) {
      remainingBalanceSub.textContent = `Includes +${formatINR(metrics.rolloverIn)} rollover`;
    } else if (metrics.rolloverIn < 0) {
      remainingBalanceSub.textContent = `Includes ${formatINR(metrics.rolloverIn)} deficit`;
    } else {
      remainingBalanceSub.textContent = 'Includes prev. month rollover';
    }
  }

  if (spentMonthLabel) spentMonthLabel.textContent = `Spent (${label})`;
  if (monthTotal) monthTotal.textContent = formatINR(metrics.personalSpentThisMonth);
  if (monthCount) {
    monthCount.textContent = `${monthExpenses.length} ${monthExpenses.length === 1 ? 'transaction' : 'transactions'}`;
  }

  if (todayTotal) todayTotal.textContent = formatINR(fromPaise(todaySpentPaise));
  if (todayDateLabel) todayDateLabel.textContent = formatDateReadable(todayIso);

  let todayStatus = 'green';
  let todayStatusWord = 'On track';

  if (dailyAllowancePaise > 0) {
    const todayRatio = (todaySpentPaise / dailyAllowancePaise) * 100;
    if (todayRatio < 70) {
      todayStatus = 'green';
      todayStatusWord = 'On track';
    } else if (todayRatio <= 100) {
      todayStatus = 'yellow';
      todayStatusWord = 'Careful';
    } else {
      todayStatus = 'red';
      todayStatusWord = 'Over';
    }
    const roundedLimit = Math.round(fromPaise(dailyAllowancePaise));
    if (dailyAllowanceText) dailyAllowanceText.textContent = `Today's limit: ${formatINR(roundedLimit)}`;
    if (walletTodayLimitText) {
      walletTodayLimitText.textContent =
        todayLeftPaise >= 0
          ? formatINR(Math.round(fromPaise(todayLeftPaise)))
          : `Over ${formatINR(Math.round(fromPaise(Math.abs(todayLeftPaise))))}`;
    }
    currentDailyFormulaText = `Daily limit: ${formatINR(roundedLimit)} (${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left in month)`;
  } else if (todaySpentPaise > 0) {
    todayStatus = 'red';
    todayStatusWord = 'Over';
    if (dailyAllowanceText) dailyAllowanceText.textContent = 'No allowance left';
    if (walletTodayLimitText) walletTodayLimitText.textContent = '₹0';
    currentDailyFormulaText = 'Auto-set: ₹0 balance remaining for the rest of this month';
  } else {
    if (dailyAllowanceText) dailyAllowanceText.textContent = "Set budget for today's limit";
    if (walletTodayLimitText) walletTodayLimitText.textContent = '--';
    currentDailyFormulaText = 'Auto-set: Balance left / days remaining once a monthly budget is added';
  }

  setStatusClass(todayStatusBadge, todayStatus);
  if (todayStatusBadge) todayStatusBadge.textContent = todayStatusWord;
  setStatusClass(walletTodayLimitBtn, todayStatus);

  if (walletSafePace) {
    walletSafePace.classList.remove('is-warn', 'is-over');
    if (dailyAllowancePaise > 0) {
      const paceAmt = Math.round(fromPaise(dailyAllowancePaise));
      walletSafePace.textContent = `Safe pace: ${formatINR(paceAmt)}/day (${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left)`;
      if (todayStatus === 'yellow') walletSafePace.classList.add('is-warn');
      else if (todayStatus === 'red') walletSafePace.classList.add('is-over');
    } else if (metrics.remainingBalance < 0) {
      walletSafePace.textContent = `Over budget by ${formatINR(Math.abs(metrics.remainingBalance))} (${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left)`;
      walletSafePace.classList.add('is-over');
    } else {
      walletSafePace.textContent = '';
    }
  }

  renderUnderLimitStreak();

  let cashPaise = 0;
  let upiLitePaise = 0;
  let upiBankPaise = 0;

  monthExpenses.forEach((e) => {
    const p = getTxWalletPaise(e);
    if (e.mode === 'Cash') cashPaise += p;
    else if (e.mode === 'UPI Lite') upiLitePaise += p;
    else if (e.mode === 'Bank Account' || e.mode === 'UPI Bank') upiBankPaise += p;
  });

  if (cashTotal) cashTotal.textContent = formatINR(fromPaise(cashPaise));
  if (upiLiteTotal) upiLiteTotal.textContent = formatINR(fromPaise(upiLitePaise));
  if (upiBankTotal) upiBankTotal.textContent = formatINR(fromPaise(upiBankPaise));
}

function renderUnderLimitStreak() {
  if (!underLimitStreakPill || !underLimitStreakText) return;
  currentStreakInfo = AnalyticsEngine.calculateUnderLimitStreak(appData);
  const { streak } = currentStreakInfo;
  if (streak >= 1) {
    underLimitStreakText.textContent = `${streak}d streak`;
    underLimitStreakPill.classList.remove('hidden');
  } else {
    underLimitStreakPill.classList.add('hidden');
  }
}

function renderPendingLentPill() {
  if (!pendingLentFilterBtn || !pendingLentText) return;
  const summary = getPendingLentSummary(appData);
  if (summary.totalPaise > 0) {
    pendingLentText.textContent = `Pending: ${formatINR(summary.total)}`;
    pendingLentFilterBtn.classList.remove('hidden');
    pendingLentFilterBtn.classList.toggle('is-active', pendingLentFilterActive);
    pendingLentFilterBtn.setAttribute('aria-pressed', pendingLentFilterActive ? 'true' : 'false');
  } else {
    pendingLentFilterActive = false;
    pendingLentFilterBtn.classList.add('hidden');
    pendingLentFilterBtn.classList.remove('is-active');
    pendingLentFilterBtn.setAttribute('aria-pressed', 'false');
  }
}

function renderMoMComparison() {
  if (!momDeltaBadge || !momPrevTotal) return;
  const mom = AnalyticsEngine.calculateMoMComparison(activeMonth);
  const prevLabel = formatMonthLabel(mom.prevYm);

  if (momSubtitle) momSubtitle.textContent = `Comparing against ${prevLabel}`;
  if (momPrevLabel) momPrevLabel.textContent = `Spent in ${prevLabel}`;
  momPrevTotal.textContent = formatINR(mom.prevSpent);
  if (momDailyAvg) momDailyAvg.textContent = `Daily avg: ${formatINR(Math.round(mom.dailyAvg))}`;

  if (!mom.hasPrev) {
    setStatusClass(momDeltaBadge, 'green');
    momDeltaBadge.textContent = 'Baseline';
  } else if (mom.pctChange <= 0) {
    setStatusClass(momDeltaBadge, 'green');
    momDeltaBadge.textContent = `${mom.pctChange}%`;
  } else if (mom.pctChange <= 15) {
    setStatusClass(momDeltaBadge, 'yellow');
    momDeltaBadge.textContent = `+${mom.pctChange}%`;
  } else {
    setStatusClass(momDeltaBadge, 'red');
    momDeltaBadge.textContent = `+${mom.pctChange}%`;
  }

  if (momTopShiftCategory && momTopShiftDetail) {
    if (mom.topCat === '--' || mom.topDiff === 0) {
      momTopShiftCategory.textContent = '--';
      momTopShiftDetail.textContent = 'No shift recorded';
    } else {
      momTopShiftCategory.textContent = mom.topCat;
      const sign = mom.topDiff > 0 ? '+' : '-';
      momTopShiftDetail.textContent = `${sign}${formatINR(Math.abs(mom.topDiff))} vs ${prevLabel}`;
    }
  }
}

function renderCategoryBreakdown(items = AnalyticsEngine.getMonthExpenses(activeMonth)) {
  if (!categoryDonut) return;
  const totalPaise = items.reduce((s, e) => s + getTxPersonalPaise(e), 0);
  const total = fromPaise(totalPaise);
  if (breakdownMonthLabel) breakdownMonthLabel.textContent = formatMonthLabel(activeMonth);

  const totals = { ...AnalyticsEngine.getCategoryTotals(activeMonth) };
  const caps = appData.categoryCaps || {};

  Object.keys(caps).forEach((cat) => {
    if (caps[cat] > 0 && totals[cat] === undefined) {
      totals[cat] = 0;
    }
  });

  const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  clearEl(categoryDonut);

  if (sorted.length === 0) {
    categoryDonut.appendChild(createEl('p', { cls: 'empty-state', text: 'No expenses recorded yet.' }));
    return;
  }

  const summary = createEl('div', { cls: 'cat-bars-summary' }, [
    createEl('span', { cls: 'muted-text', text: 'Total Spent' }),
    createEl('strong', { text: formatINR(total) })
  ]);

  const ul = createEl('ul', { cls: 'cat-bars-list' });
  sorted.forEach(([cat, val]) => {
    const valPaise = toPaise(val);
    const cap = Number(caps[cat] || 0);
    const capPaise = toPaise(cap);
    const sharePct = totalPaise > 0 ? Math.round((valPaise / totalPaise) * 100) : 0;
    const barPct =
      capPaise > 0
        ? Math.min(100, Math.max(valPaise > 0 ? 2 : 0, Math.round((valPaise / capPaise) * 100)))
        : totalPaise > 0
          ? Math.min(100, Math.max(1, sharePct))
          : 0;

    let capStateClass = '';
    let capBadgeNode = null;
    if (capPaise > 0) {
      const capRatio = (valPaise / capPaise) * 100;
      if (capRatio > 100) capStateClass = 'cap-over';
      else if (capRatio >= 80) capStateClass = 'cap-warn';
      capBadgeNode = createEl('span', {
        cls: `cap-badge ${capStateClass}`.trim(),
        text: `Cap ${formatINR(cap)}`
      });
    }

    const catCls = CATEGORY_CLASS[cat] || 'cat-other';
    const pctText = `${capPaise > 0 ? Math.round((valPaise / capPaise) * 100) : sharePct}%`;

    const li = createEl(
      'li',
      { cls: `cat-bar-item ${catCls} ${capStateClass}`.trim() },
      [
        createEl('div', { cls: 'cat-bar-top' }, [
          createEl('span', { cls: 'cat-bar-label' }, [
            createEl('span', { cls: 'donut-dot' }),
            createEl('span', { cls: 'donut-legend-name', text: cat }),
            capBadgeNode
          ]),
          createEl('span', { cls: 'cat-bar-values' }, [
            createEl('span', { cls: 'donut-legend-amt', text: formatINR(val) }),
            createEl('span', { cls: 'donut-legend-pct', text: pctText })
          ])
        ]),
        createEl('div', { cls: 'cat-bar-track' }, [
          createEl('div', { cls: `cat-bar-fill ${capStateClass} w-${barPct}`.trim() })
        ])
      ]
    );
    ul.appendChild(li);
  });

  categoryDonut.appendChild(summary);
  categoryDonut.appendChild(ul);
}

function renderRecent(all = AnalyticsEngine.getMonthExpenses(activeMonth)) {
  if (!recentList || !recentCount) return;
  clearEl(recentList);

  if (all.length === 0) {
    recentCount.textContent = `No entries in ${formatMonthLabel(activeMonth)}`;
    recentList.appendChild(createEl('p', { cls: 'empty-state', text: 'No expenses in this month yet.' }));
    if (recentSeeAllBtn) recentSeeAllBtn.classList.add('hidden');
    return;
  }

  const latest = all.slice(0, 3);
  recentCount.textContent = `Latest ${latest.length} of ${all.length}`;
  const frag = document.createDocumentFragment();
  latest.forEach((tx) => frag.appendChild(buildTransactionRowNode(tx)));
  recentList.appendChild(frag);
  if (recentSeeAllBtn) recentSeeAllBtn.classList.remove('hidden');
}

function renderTransactions(monthItems = AnalyticsEngine.getMonthExpenses(activeMonth)) {
  renderPendingLentPill();
  if (!transactionList) return;
  const catFilter = filterCategory ? filterCategory.value : 'ALL';
  const modeFilter = filterPayment ? filterPayment.value : 'ALL';
  const query = searchInput ? searchInput.value.trim().toLowerCase() : '';

  const sourceItems = pendingLentFilterActive
    ? (appData.expenses || [])
        .filter((e) => e && e.isLent && !e.settled)
        .slice()
        .sort(compareTransactionsDesc)
    : monthItems;

  const filtered = sourceItems
    .filter((e) => (catFilter === 'ALL' ? true : e.category === catFilter))
    .filter((e) => (modeFilter === 'ALL' ? true : e.mode === modeFilter))
    .filter((e) => {
      if (!query) return true;
      return (
        (e.note && e.note.toLowerCase().includes(query)) ||
        (e.lentTo && e.lentTo.toLowerCase().includes(query)) ||
        e.category.toLowerCase().includes(query) ||
        e.mode.toLowerCase().includes(query) ||
        String(e.amount).includes(query)
      );
    });

  if (historyCount) {
    historyCount.textContent = pendingLentFilterActive
      ? `Showing ${filtered.length} pending lent ${filtered.length === 1 ? 'entry' : 'entries'}`
      : `Showing ${filtered.length} ${filtered.length === 1 ? 'entry' : 'entries'}`;
  }

  clearEl(transactionList);

  if (filtered.length === 0) {
    transactionList.appendChild(
      createEl('p', {
        cls: 'empty-state',
        text: pendingLentFilterActive
          ? 'No pending unsettled lent entries.'
          : 'No matching expenses for this month.'
      })
    );
    return;
  }

  const visible = filtered.slice(0, txVisibleLimit);
  const frag = document.createDocumentFragment();
  visible.forEach((tx) => frag.appendChild(buildTransactionRowNode(tx)));

  if (filtered.length > visible.length) {
    const remaining = filtered.length - visible.length;
    frag.appendChild(
      createEl('button', {
        type: 'button',
        cls: 'btn btn-secondary full-width',
        dataset: { loadMore: 'true' },
        text: `Show more (${remaining} remaining)`
      })
    );
  }

  transactionList.appendChild(frag);
}

/* ============================================================================
   20. SHORTCUTS MANAGER (1-TAP ADD NOW) & MONTHLY FIXED BILLS MANAGER
   ============================================================================ */
const TAB_KEY = 'expenseflow_mobile_tab';
const TABS = ['home', 'transactions', 'insights', 'more'];
const KEYBOARD_INPUT_TYPES = ['text', 'number', 'search', 'email', 'tel', 'url', 'password'];

const tabbar = document.getElementById('mobileTabbar');
const tabButtons = tabbar ? Array.from(tabbar.querySelectorAll('.mobile-tab')) : [];
const moreList = document.getElementById('moreList');

const openQuickAddBtn = document.getElementById('openQuickAddBtn');
const openRecurringQuickBtn = document.getElementById('openRecurringQuickBtn');
const saveAsShortcutBtn = document.getElementById('saveAsShortcutBtn');
const shortcutsModal = document.getElementById('shortcutsModal');
const addNewShortcutModalBtn = document.getElementById('addNewShortcutModalBtn');
const closeShortcutsBtn = document.getElementById('closeShortcutsBtn');
const closeShortcutsFooterBtn = document.getElementById('closeShortcutsFooterBtn');
const shortcutsList = document.getElementById('shortcutsList');

const quickLogConfirmBox = document.getElementById('quickLogConfirmBox');
const quickLogConfirmTitle = document.getElementById('quickLogConfirmTitle');
const quickLogConfirmMeta = document.getElementById('quickLogConfirmMeta');
const quickLogAmountInput = document.getElementById('quickLogAmountInput');
const confirmQuickLogBtn = document.getElementById('confirmQuickLogBtn');
const cancelQuickLogBtn = document.getElementById('cancelQuickLogBtn');

const shortcutEditorBox = document.getElementById('shortcutEditorBox');
const shortcutEditorTitle = document.getElementById('shortcutEditorTitle');
const scAmount = document.getElementById('scAmount');
const scCategory = document.getElementById('scCategory');
const scMode = document.getElementById('scMode');
const scNote = document.getElementById('scNote');
const saveShortcutEditBtn = document.getElementById('saveShortcutEditBtn');
const cancelShortcutEditBtn = document.getElementById('cancelShortcutEditBtn');

let editingShortcutId = null;
let pendingQuickLogShortcut = null;
let isSavingShortcut = false;

const recurringModal = document.getElementById('recurringModal');
const addNewRecurringBtn = document.getElementById('addNewRecurringBtn');
const closeRecurringBtn = document.getElementById('closeRecurringBtn');
const closeRecurringFooterBtn = document.getElementById('closeRecurringFooterBtn');
const applyRecurringNowBtn = document.getElementById('applyRecurringNowBtn');
const recurringEditorBox = document.getElementById('recurringEditorBox');
const recurringEditorTitle = document.getElementById('recurringEditorTitle');
const recAmount = document.getElementById('recAmount');
const recCategory = document.getElementById('recCategory');
const recMode = document.getElementById('recMode');
const recNote = document.getElementById('recNote');
const saveRecurringEditBtn = document.getElementById('saveRecurringEditBtn');
const cancelRecurringEditBtn = document.getElementById('cancelRecurringEditBtn');
const recurringList = document.getElementById('recurringList');

let editingRecurringId = null;

function getCurrentTab() {
  return document.body.getAttribute('data-mobile-tab') || 'home';
}

function pushModalHistoryState(modalName) {
  try {
    if (window.history && window.history.pushState) {
      const cur = window.history.state;
      if (cur && cur.tyrModal === modalName) return;
      window.history.pushState(
        { tyrView: getCurrentTab(), tyrModal: modalName },
        '',
        window.location.pathname
      );
    }
  } catch {
    /* ignore */
  }
}

function closeShortcutsModalUI() {
  closeModal(shortcutsModal);
  if (shortcutEditorBox) shortcutEditorBox.classList.add('hidden');
  if (quickLogConfirmBox) quickLogConfirmBox.classList.add('hidden');
  editingShortcutId = null;
  pendingQuickLogShortcut = null;
}

function openShortcutsModal(startInCreateMode = false) {
  if (!shortcutsModal) return;
  editingShortcutId = null;
  pendingQuickLogShortcut = null;
  if (quickLogConfirmBox) quickLogConfirmBox.classList.add('hidden');
  renderShortcutsList();
  if (shortcutsModal.classList.contains('hidden')) {
    pushModalHistoryState('shortcuts');
  }
  openModalWithFocus(shortcutsModal, startInCreateMode ? scAmount : addNewShortcutModalBtn);

  if (startInCreateMode) startCreateShortcut();
  else if (shortcutEditorBox) shortcutEditorBox.classList.add('hidden');
}

function closeShortcutsModal(fromPopState = false) {
  if (!shortcutsModal || shortcutsModal.classList.contains('hidden')) return;
  closeShortcutsModalUI();
  if (!fromPopState && window.history && window.history.replaceState && window.history.state && window.history.state.modal === 'shortcuts') {
    try { window.history.replaceState({ tab: getCurrentTab() }, ''); } catch { /* ignore */ }
  }
}

function startCreateShortcut() {
  editingShortcutId = null;
  pendingQuickLogShortcut = null;
  if (quickLogConfirmBox) quickLogConfirmBox.classList.add('hidden');
  if (shortcutEditorTitle) shortcutEditorTitle.textContent = 'New Shortcut';
  if (scAmount) scAmount.value = '';
  if (scCategory) scCategory.value = 'Food';
  if (scMode) scMode.value = 'Cash';
  if (scNote) scNote.value = '';
  if (shortcutEditorBox) shortcutEditorBox.classList.remove('hidden');
  setTimeout(() => scAmount && scAmount.focus(), 40);
}

function startEditShortcut(sc) {
  editingShortcutId = sc.id;
  pendingQuickLogShortcut = null;
  if (quickLogConfirmBox) quickLogConfirmBox.classList.add('hidden');
  if (shortcutEditorTitle) shortcutEditorTitle.textContent = 'Edit Shortcut';
  if (scAmount) scAmount.value = sc.amount;
  if (scCategory) scCategory.value = sc.category;
  if (scMode) scMode.value = sc.mode;
  if (scNote) scNote.value = sc.note || '';
  if (shortcutEditorBox) shortcutEditorBox.classList.remove('hidden');
  setTimeout(() => {
    if (scAmount) {
      scAmount.focus();
      scAmount.select();
    }
  }, 40);
}

function promptShortcutAmount(sc) {
  pendingQuickLogShortcut = sc;
  if (shortcutEditorBox) shortcutEditorBox.classList.add('hidden');
  const title = sc.note ? `${sc.note} (${sc.category})` : sc.category;
  if (quickLogConfirmTitle) quickLogConfirmTitle.textContent = `Add ${title}`;
  if (quickLogConfirmMeta) {
    quickLogConfirmMeta.textContent = `${sc.mode} • Saved default: ${formatINR(sc.amount)} (stays unchanged)`;
  }
  if (quickLogAmountInput) quickLogAmountInput.value = sc.amount;
  if (quickLogConfirmBox) quickLogConfirmBox.classList.remove('hidden');
  setTimeout(() => {
    if (quickLogAmountInput) {
      quickLogAmountInput.focus();
      quickLogAmountInput.select();
    }
  }, 40);
}

async function commitShortcutExpense(sc, overrideAmount) {
  if (!canPerformMutation()) return;
  const finalAmount = parseStrictAmount(overrideAmount);
  if (finalAmount === null) {
    if (quickLogAmountInput) quickLogAmountInput.focus();
    showAppToast('Enter a valid amount between ₹0.01 and ₹10,00,00,000');
    return;
  }

  const today = getTodayISO();
  const nowDt = new Date();
  const entry = {
    id: generateNumericId(),
    amount: finalAmount,
    category: sc.category,
    mode: sc.mode,
    date: today,
    time: formatTime12Hour(nowDt),
    timestamp: nowDt.getTime(),
    note: sanitizeText(sc.note || '', 60),
    updatedAt: nowDt.getTime()
  };

  const entryMonth = today.slice(0, 7);
  const hasMonthBudget = (Number(appData.budgets[entryMonth]) || 0) > 0;
  const reminder = getSavedReminder();
  const hasDeferredThisMonth = reminder && reminder.month === entryMonth;

  closeShortcutsModal(false);

  if (!hasMonthBudget && !hasDeferredThisMonth) {
    openBudgetPrompt(
      entryMonth,
      `No budget set for ${formatMonthLabel(entryMonth)} yet. Add your monthly budget before recording ${formatINR(finalAmount)}?`,
      entry
    );
    return;
  }

  appData.expenses.unshift(entry);
  if (entryMonth !== activeMonth) {
    activeMonth = entryMonth;
    if (activeMonthInput) activeMonthInput.value = activeMonth;
  }

  renderAll({ soundCue: 'deducted', targetYm: entryMonth });
  await StorageService.saveData(appData);
  showAppToast(`Added ${formatINR(entry.amount)} — Undo`, async () => {
    await deleteExpenseById(entry.id, true);
    showAppToast('Expense undone');
  });
}

async function handleQuickLogConfirmAction(e) {
  if (e) {
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
  }
  if (isSavingShortcut || !pendingQuickLogShortcut) return;
  isSavingShortcut = true;
  setTimeout(() => {
    isSavingShortcut = false;
  }, 400);

  const sc = pendingQuickLogShortcut;
  const amtVal = quickLogAmountInput ? quickLogAmountInput.value : '';
  if (quickLogAmountInput && typeof quickLogAmountInput.blur === 'function') {
    quickLogAmountInput.blur();
  }
  await commitShortcutExpense(sc, amtVal);
}

onEl(openQuickAddBtn, 'click', () => openShortcutsModal(false));
onEl(openRecurringQuickBtn, 'click', openRecurringModal);
onEl(headerShortcutsBtn, 'click', () => openShortcutsModal(false));
onEl(addNewShortcutModalBtn, 'click', startCreateShortcut);
onEl(closeShortcutsBtn, 'click', () => closeShortcutsModal(false));
onEl(closeShortcutsFooterBtn, 'click', () => closeShortcutsModal(false));

bindSingleTapAction(confirmQuickLogBtn, 'shortcut:confirm', handleQuickLogConfirmAction);

bindSingleTapAction(cancelQuickLogBtn, 'shortcut:cancelQuick', () => {
  pendingQuickLogShortcut = null;
  if (quickLogConfirmBox) quickLogConfirmBox.classList.add('hidden');
});

onEl(quickLogAmountInput, 'keydown', (e) => {
  if (e.key === 'Enter') {
    handleQuickLogConfirmAction(e);
  }
});

bindSingleTapAction(saveAsShortcutBtn, 'form:saveShortcut', async () => {
  if (!canPerformMutation()) return;
  const amount = parseStrictAmount(amountInput ? amountInput.value : '');
  if (amount === null) {
    if (amountInput) amountInput.focus();
    showAppToast('Enter a valid amount first');
    return;
  }

  const mode = selectedMode === 'Cash' ? 'Cash' : selectedUpiType;
  const category =
    categoryInput && VALID_CATEGORIES.has(categoryInput.value) ? categoryInput.value : 'Other';

  appData.shortcuts.push({
    id: generateNumericId(),
    amount,
    category,
    mode,
    note: sanitizeText(noteInput ? noteInput.value : '', 40),
    updatedAt: Date.now()
  });

  await StorageService.saveData(appData);
  renderMoreList();
  showAppToast(`Saved shortcut: ${formatINR(amount)}`);
});

bindSingleTapAction(cancelShortcutEditBtn, 'shortcut:cancelEdit', () => {
  editingShortcutId = null;
  if (shortcutEditorBox) shortcutEditorBox.classList.add('hidden');
});

bindSingleTapAction(saveShortcutEditBtn, 'shortcut:saveEdit', async () => {
  if (!canPerformMutation()) return;
  const val = parseStrictAmount(scAmount ? scAmount.value : '');
  if (val === null) {
    if (scAmount) scAmount.focus();
    showAppToast('Enter a valid amount between ₹0.01 and ₹10,00,00,000');
    return;
  }

  const cat = scCategory && VALID_CATEGORIES.has(scCategory.value) ? scCategory.value : 'Other';
  const mode = scMode && VALID_MODES.has(scMode.value) ? scMode.value : 'Cash';
  const note = sanitizeText(scNote ? scNote.value : '', 40);

  if (editingShortcutId === null) {
    appData.shortcuts.push({
      id: generateNumericId(),
      amount: val,
      category: cat,
      mode,
      note,
      updatedAt: Date.now()
    });
    await StorageService.saveData(appData);
    showAppToast(`Saved shortcut: ${formatINR(val)}`);
  } else {
    const idx = appData.shortcuts.findIndex((s) => normalizeId(s.id) === editingShortcutId);
    if (idx !== -1) {
      appData.shortcuts[idx] = {
        ...appData.shortcuts[idx],
        amount: val,
        category: cat,
        mode,
        note,
        updatedAt: Date.now()
      };
      await StorageService.saveData(appData);
      showAppToast('Shortcut updated');
    }
  }

  editingShortcutId = null;
  if (shortcutEditorBox) shortcutEditorBox.classList.add('hidden');
  renderShortcutsList();
  renderMoreList();
});

function renderShortcutsList() {
  if (!shortcutsList) return;
  clearEl(shortcutsList);

  if (!appData.shortcuts || appData.shortcuts.length === 0) {
    shortcutsList.appendChild(
      createEl('p', { cls: 'empty-state' }, [
        'No shortcuts yet. Tap ',
        createEl('strong', { text: '+ Add' }),
        ' above or ',
        createEl('strong', { text: 'Save' }),
        ' on Add Expense.'
      ])
    );
    return;
  }

  const frag = document.createDocumentFragment();
  appData.shortcuts.forEach((sc, idx) => {
    const meta = MODE_META[sc.mode] || MODE_META.Cash;
    const titleText = sc.note || sc.category;
    const subText = sc.note ? `${sc.category} • ` : '';

    const row = createEl('div', { cls: 'shortcut-row', dataset: { scId: sc.id } }, [
      createEl(
        'button',
        {
          type: 'button',
          cls: 'shortcut-tap-area',
          dataset: { scAction: 'use' },
          attrs: { 'aria-label': `Use shortcut ${titleText} ${formatINR(sc.amount)}` }
        },
        [
          createEl('div', { cls: 'shortcut-main' }, [
            createEl('strong', { text: titleText }),
            createEl('span', { cls: 'shortcut-amt', text: formatINR(sc.amount) })
          ]),
          createEl('div', { cls: 'shortcut-sub' }, [
            subText ? createEl('span', { text: subText }) : null,
            createEl('span', { cls: `badge ${meta.cls}`, text: meta.label })
          ])
        ]
      ),
      createEl('div', { cls: 'shortcut-controls' }, [
        createEl(
          'button',
          {
            type: 'button',
            cls: 'sc-icon-btn',
            disabled: idx === 0,
            dataset: { scAction: 'up' },
            attrs: { 'aria-label': `Move ${titleText} shortcut up`, title: 'Move up' }
          },
          createSvg('arrowUp', 'ui-svg-xs')
        ),
        createEl(
          'button',
          {
            type: 'button',
            cls: 'sc-icon-btn',
            disabled: idx === appData.shortcuts.length - 1,
            dataset: { scAction: 'down' },
            attrs: { 'aria-label': `Move ${titleText} shortcut down`, title: 'Move down' }
          },
          createSvg('arrowDown', 'ui-svg-xs')
        ),
        createEl(
          'button',
          {
            type: 'button',
            cls: 'sc-icon-btn',
            dataset: { scAction: 'edit' },
            attrs: { 'aria-label': `Edit ${titleText} shortcut`, title: 'Edit' }
          },
          createSvg('edit', 'ui-svg-xs')
        ),
        createEl(
          'button',
          {
            type: 'button',
            cls: 'sc-icon-btn sc-del',
            dataset: { scAction: 'delete' },
            attrs: { 'aria-label': `Delete ${titleText} shortcut`, title: 'Delete' }
          },
          createSvg('close', 'ui-svg-xs')
        )
      ])
    ]);
    frag.appendChild(row);
  });

  shortcutsList.appendChild(frag);
}

onEl(shortcutsList, 'click', async (e) => {
  const actionBtn = e.target.closest('[data-sc-action]');
  const row = e.target.closest('.shortcut-row');
  if (!actionBtn || !row) return;

  const id = normalizeId(row.dataset.scId);
  const idx = appData.shortcuts.findIndex((s) => normalizeId(s.id) === id);
  if (idx === -1) return;

  const action = actionBtn.dataset.scAction;
  if (action === 'use') {
    promptShortcutAmount(appData.shortcuts[idx]);
  } else if (action === 'edit') {
    startEditShortcut(appData.shortcuts[idx]);
  } else if (action === 'delete') {
    recordTombstone(id);
    appData.shortcuts.splice(idx, 1);
    await StorageService.saveData(appData);
    renderShortcutsList();
    renderMoreList();
    showAppToast('Shortcut deleted');
  } else if (action === 'up' && idx > 0) {
    const temp = appData.shortcuts[idx - 1];
    appData.shortcuts[idx - 1] = appData.shortcuts[idx];
    appData.shortcuts[idx] = temp;
    await StorageService.saveData(appData);
    renderShortcutsList();
  } else if (action === 'down' && idx < appData.shortcuts.length - 1) {
    const temp = appData.shortcuts[idx + 1];
    appData.shortcuts[idx + 1] = appData.shortcuts[idx];
    appData.shortcuts[idx] = temp;
    await StorageService.saveData(appData);
    renderShortcutsList();
  }
});

/* Recurring Bills Manager */
function closeRecurringModalUI() {
  closeModal(recurringModal);
  if (recurringEditorBox) recurringEditorBox.classList.add('hidden');
  editingRecurringId = null;
}

function openRecurringModal() {
  if (!recurringModal) return;
  editingRecurringId = null;
  if (recurringEditorBox) recurringEditorBox.classList.add('hidden');
  if (applyRecurringNowBtn) applyRecurringNowBtn.disabled = false;
  renderRecurringList();
  if (recurringModal.classList.contains('hidden')) {
    pushModalHistoryState('recurring');
  }
  openModalWithFocus(recurringModal, addNewRecurringBtn);
}

function closeRecurringModal(fromPopState = false) {
  if (!recurringModal || recurringModal.classList.contains('hidden')) return;
  closeRecurringModalUI();
  if (!fromPopState && window.history && window.history.replaceState && window.history.state && window.history.state.modal === 'recurring') {
    try { window.history.replaceState({ tab: getCurrentTab() }, ''); } catch { /* ignore */ }
  }
}

function startCreateRecurring() {
  editingRecurringId = null;
  if (recurringEditorTitle) recurringEditorTitle.textContent = 'New Monthly Bill';
  if (recAmount) recAmount.value = '';
  if (recCategory) recCategory.value = 'Room/Hostel';
  if (recMode) recMode.value = 'Bank Account';
  if (recNote) recNote.value = '';
  if (recurringEditorBox) recurringEditorBox.classList.remove('hidden');
  setTimeout(() => recAmount && recAmount.focus(), 40);
}

function startEditRecurring(bill) {
  editingRecurringId = normalizeId(bill.id);
  if (recurringEditorTitle) recurringEditorTitle.textContent = 'Edit Monthly Bill';
  if (recAmount) recAmount.value = bill.amount;
  if (recCategory) recCategory.value = bill.category;
  if (recMode) recMode.value = bill.mode;
  if (recNote) recNote.value = bill.note || '';
  if (recurringEditorBox) recurringEditorBox.classList.remove('hidden');
  setTimeout(() => {
    if (recAmount) {
      recAmount.focus();
      recAmount.select();
    }
  }, 40);
}

async function addSingleRecurringBillNow(bill) {
  if (!canPerformMutation()) return;
  const todayIso = getTodayISO();
  const billDate = activeMonth === todayIso.slice(0, 7) ? todayIso : `${activeMonth}-01`;
  const nowDt = new Date();
  const entry = {
    id: generateNumericId(),
    amount: roundMoney(bill.amount),
    category: bill.category,
    mode: bill.mode,
    date: billDate,
    time: formatTime12Hour(nowDt),
    timestamp: nowDt.getTime(),
    note: sanitizeText(bill.note || 'Monthly Fixed Bill', 60),
    updatedAt: nowDt.getTime()
  };

  appData.expenses.unshift(entry);
  closeRecurringModal(false);
  renderAll({ soundCue: 'deducted', targetYm: activeMonth });
  await StorageService.saveData(appData);
  showAppToast(`Added ${formatINR(entry.amount)} — Undo`, async () => {
    await deleteExpenseById(entry.id, true);
    showAppToast('Expense undone');
  });
}

onEl(addNewRecurringBtn, 'click', startCreateRecurring);
onEl(closeRecurringBtn, 'click', () => closeRecurringModal(false));
onEl(closeRecurringFooterBtn, 'click', () => closeRecurringModal(false));
bindSingleTapAction(cancelRecurringEditBtn, 'recurring:cancelEdit', () => {
  editingRecurringId = null;
  if (recurringEditorBox) recurringEditorBox.classList.add('hidden');
});

bindSingleTapAction(saveRecurringEditBtn, 'recurring:saveEdit', async () => {
  if (!canPerformMutation()) return;
  const val = parseStrictAmount(recAmount ? recAmount.value : '');
  if (val === null) {
    if (recAmount) recAmount.focus();
    showAppToast('Enter a valid amount between ₹0.01 and ₹10,00,00,000');
    return;
  }

  const cat = recCategory && VALID_CATEGORIES.has(recCategory.value) ? recCategory.value : 'Other';
  const mode = recMode && VALID_MODES.has(recMode.value) ? recMode.value : 'Bank Account';
  const note = sanitizeText(recNote ? recNote.value : '', 40);

  if (editingRecurringId === null) {
    appData.recurring.push({
      id: generateNumericId(),
      amount: val,
      category: cat,
      mode,
      note,
      updatedAt: Date.now()
    });
    await StorageService.saveData(appData);
    showAppToast(`Saved monthly bill: ${formatINR(val)}`);
  } else {
    const idx = appData.recurring.findIndex((r) => normalizeId(r.id) === editingRecurringId);
    if (idx !== -1) {
      appData.recurring[idx] = {
        ...appData.recurring[idx],
        amount: val,
        category: cat,
        mode,
        note,
        updatedAt: Date.now()
      };
      await StorageService.saveData(appData);
      showAppToast('Monthly bill updated');
    }
  }

  editingRecurringId = null;
  if (recurringEditorBox) recurringEditorBox.classList.add('hidden');
  renderRecurringList();
  renderMoreList();
});

bindSingleTapAction(applyRecurringNowBtn, 'recurring:applyNow', async () => {
  if (!applyRecurringNowBtn || applyRecurringNowBtn.disabled || !canPerformMutation()) return;
  const bills = appData.recurring || [];
  if (bills.length === 0) {
    showAppToast('Add a monthly bill first using + Add');
    return;
  }

  const monthItems = AnalyticsEngine.getMonthExpenses(activeMonth);
  const alreadyHasAny = bills.some((b) =>
    monthItems.some(
      (tx) =>
        tx.category === b.category &&
        toPaise(tx.amount) === toPaise(b.amount) &&
        (tx.note || '') === (b.note || 'Monthly Fixed Bill')
    )
  );

  if (alreadyHasAny) {
    const proceed = confirm(
      `One or more recurring bills already exist in ${formatMonthLabel(activeMonth)}. Add them again anyway?`
    );
    if (!proceed) return;
  }

  applyRecurringNowBtn.disabled = true;
  const todayIso = getTodayISO();
  const billDate = activeMonth === todayIso.slice(0, 7) ? todayIso : `${activeMonth}-01`;
  bills.forEach((bill) => {
    const nowDt = new Date();
    appData.expenses.unshift({
      id: generateNumericId(),
      amount: roundMoney(bill.amount),
      category: bill.category,
      mode: bill.mode,
      date: billDate,
      time: formatTime12Hour(nowDt),
      timestamp: nowDt.getTime(),
      note: sanitizeText(bill.note || 'Monthly Fixed Bill', 60),
      updatedAt: nowDt.getTime()
    });
  });

  closeRecurringModal(false);
  renderAll({ soundCue: 'deducted', targetYm: activeMonth });
  await StorageService.saveData(appData);
  showAppToast(
    `Added ${bills.length} recurring ${bills.length === 1 ? 'bill' : 'bills'} to ${formatMonthLabel(activeMonth)}`
  );
});

function renderRecurringList() {
  if (!recurringList) return;
  clearEl(recurringList);
  const bills = appData.recurring || [];

  if (bills.length === 0) {
    recurringList.appendChild(
      createEl('p', { cls: 'empty-state' }, [
        'No fixed monthly bills yet. Tap ',
        createEl('strong', { text: '+ Add' }),
        ' above for Rent, Wi-Fi, or Mess bills.'
      ])
    );
    return;
  }

  const frag = document.createDocumentFragment();
  bills.forEach((bill) => {
    const meta = MODE_META[bill.mode] || MODE_META.Cash;
    const titleText = bill.note || bill.category;
    const subText = bill.note ? `${bill.category} • Tap to add now • ` : 'Tap to add now • ';

    const row = createEl('div', { cls: 'shortcut-row', dataset: { recId: bill.id } }, [
      createEl(
        'button',
        {
          type: 'button',
          cls: 'shortcut-tap-area',
          dataset: { recAction: 'use' },
          attrs: {
            'aria-label': `Add ${titleText} ${formatINR(bill.amount)} now`,
            title: 'Tap to log this bill now'
          }
        },
        [
          createEl('div', { cls: 'shortcut-main' }, [
            createEl('strong', { text: titleText }),
            createEl('span', { cls: 'shortcut-amt', text: `${formatINR(bill.amount)} / mo` })
          ]),
          createEl('div', { cls: 'shortcut-sub' }, [
            createEl('span', { text: subText }),
            createEl('span', { cls: `badge ${meta.cls}`, text: meta.label })
          ])
        ]
      ),
      createEl('div', { cls: 'shortcut-controls' }, [
        createEl(
          'button',
          {
            type: 'button',
            cls: 'sc-icon-btn',
            dataset: { recAction: 'edit' },
            attrs: { 'aria-label': `Edit ${titleText} monthly bill`, title: 'Edit' }
          },
          createSvg('edit', 'ui-svg-xs')
        ),
        createEl(
          'button',
          {
            type: 'button',
            cls: 'sc-icon-btn sc-del',
            dataset: { recAction: 'delete' },
            attrs: { 'aria-label': `Delete ${titleText} monthly bill`, title: 'Delete' }
          },
          createSvg('close', 'ui-svg-xs')
        )
      ])
    ]);
    frag.appendChild(row);
  });

  recurringList.appendChild(frag);
}

onEl(recurringList, 'click', async (e) => {
  const actionBtn = e.target.closest('[data-rec-action]');
  const row = e.target.closest('.shortcut-row');
  if (!actionBtn || !row) return;

  const id = normalizeId(row.dataset.recId);
  const idx = appData.recurring.findIndex((r) => normalizeId(r.id) === id);
  if (idx === -1) return;

  const action = actionBtn.dataset.recAction;
  if (action === 'use') {
    await addSingleRecurringBillNow(appData.recurring[idx]);
  } else if (action === 'edit') {
    startEditRecurring(appData.recurring[idx]);
  } else if (action === 'delete') {
    recordTombstone(id);
    appData.recurring.splice(idx, 1);
    await StorageService.saveData(appData);
    renderRecurringList();
    renderMoreList();
    showAppToast('Monthly bill removed');
  }
});

/* ============================================================================
   21. MOBILE TABS, COLD-LAUNCH / RESUME HOME RESET & MOBILE MORE MENU
   ============================================================================ */

function applyTabUI(tab, scrollTop) {
  if (!TABS.includes(tab)) tab = 'home';
  document.body.setAttribute('data-mobile-tab', tab);
  tabButtons.forEach((btn) => {
    const on = btn.dataset.tab === tab;
    btn.classList.toggle('active', on);
    if (on) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  if (scrollTop) {
    window.scrollTo(0, 0);
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
  }
}

function closeAllModalsAndSheets(preserveUnseenWelcome = false) {
  const welcomeSeen = safeGetItem(StorageService.WELCOME_SEEN_KEY) === 'true';

  if (typeof sharedReceiptModal !== 'undefined' && sharedReceiptModal && !sharedReceiptModal.classList.contains('hidden')) {
    closeSharedReceiptModal();
  }
  if (typeof smsParserModal !== 'undefined' && smsParserModal && !smsParserModal.classList.contains('hidden')) {
    closeSmsParserModal();
  }
  if (backupHubModal && !backupHubModal.classList.contains('hidden')) {
    closeModal(backupHubModal);
  }
  if (planCapsHubModal && !planCapsHubModal.classList.contains('hidden')) {
    closeModal(planCapsHubModal);
  }
  if (editTxModal && !editTxModal.classList.contains('hidden')) {
    closeEditTransactionModal();
  }
  if (categoryCapsModal && !categoryCapsModal.classList.contains('hidden')) {
    closeModal(categoryCapsModal);
  }
  if (funEditionModal && !funEditionModal.classList.contains('hidden')) {
    closeModal(funEditionModal);
  }
  if (recurringModal && !recurringModal.classList.contains('hidden')) {
    closeRecurringModalUI();
  }
  if (shortcutsModal && !shortcutsModal.classList.contains('hidden')) {
    closeShortcutsModalUI();
  }
  if (budgetPromptModal && !budgetPromptModal.classList.contains('hidden')) {
    pendingExpenseEntry = null;
    closeModal(budgetPromptModal);
  }
  if (welcomeModal && !welcomeModal.classList.contains('hidden')) {
    if (!preserveUnseenWelcome || welcomeSeen) {
      closeModal(welcomeModal);
    }
  }
  if (budgetDrawer && !budgetDrawer.classList.contains('hidden')) {
    budgetDrawer.classList.add('hidden');
  }

  closeAmountAssistBar();
  setCategoryPickerOpen(false);
  setLentDrawerOpen(false, false);
  isSavingShortcut = false;

  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
  document.body.classList.remove('mtab-kb-open', 'kb-viewport-shrunk');
}

function resetToHomeScreen(preserveUnseenWelcome = false) {
  closeAllModalsAndSheets(preserveUnseenWelcome);
  applyTabUI('home', true);
  try {
    if (window.history && window.history.replaceState) {
      window.history.replaceState({ tyrView: 'home', tyrModal: null }, '', window.location.pathname);
    }
  } catch {
    /* ignore */
  }
}

let lastHiddenAt = 0;

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    lastHiddenAt = Date.now();
  } else if (document.visibilityState === 'visible') {
    const elapsed = lastHiddenAt > 0 ? Date.now() - lastHiddenAt : 0;
    lastHiddenAt = 0;
    if (hasPendingSharedParam()) {
      checkAndHandleSharedTarget();
    } else if (elapsed > AppConfig.RESUME_HOME_THRESHOLD_MS && !receiptOcrInFlight) {
      resetToHomeScreen(true);
    }
  }
});

window.addEventListener('pageshow', (event) => {
  lastHiddenAt = 0;
  if (hasPendingSharedParam()) {
    applyTabUI('home', true);
    checkAndHandleSharedTarget();
    return;
  }
  if (event && event.persisted && !receiptOcrInFlight) {
    resetToHomeScreen(true);
  } else {
    applyTabUI('home', true);
  }
});

function setTab(tab, scrollTop, fromPopState = false) {
  if (!TABS.includes(tab)) tab = 'home';
  const prevTab = getCurrentTab();

  if (!fromPopState && window.history && prevTab !== tab) {
    try {
      if (tab === 'home') {
        window.history.replaceState({ tyrView: 'home', tyrModal: null }, '', window.location.pathname);
      } else if (prevTab === 'home') {
        window.history.pushState({ tyrView: tab, tyrModal: null }, '', window.location.pathname);
      } else {
        window.history.replaceState({ tyrView: tab, tyrModal: null }, '', window.location.pathname);
      }
    } catch {
      /* ignore */
    }
  }

  applyTabUI(tab, scrollTop);
}

window.addEventListener('popstate', () => {
  // Step 1: Close any open modal/sheet first (cleaning up temporary receipt blobs)
  if (typeof sharedReceiptModal !== 'undefined' && sharedReceiptModal && !sharedReceiptModal.classList.contains('hidden')) {
    closeSharedReceiptModal();
    return;
  }
  if (typeof smsParserModal !== 'undefined' && smsParserModal && !smsParserModal.classList.contains('hidden')) {
    closeSmsParserModal();
    return;
  }
  if (backupHubModal && !backupHubModal.classList.contains('hidden')) {
    closeModal(backupHubModal);
    return;
  }
  if (planCapsHubModal && !planCapsHubModal.classList.contains('hidden')) {
    closeModal(planCapsHubModal);
    return;
  }
  if (editTxModal && !editTxModal.classList.contains('hidden')) {
    closeEditTransactionModal();
    return;
  }
  if (categoryCapsModal && !categoryCapsModal.classList.contains('hidden')) {
    closeModal(categoryCapsModal);
    return;
  }
  if (funEditionModal && !funEditionModal.classList.contains('hidden')) {
    closeModal(funEditionModal);
    return;
  }
  if (recurringModal && !recurringModal.classList.contains('hidden')) {
    closeRecurringModalUI();
    return;
  }
  if (shortcutsModal && !shortcutsModal.classList.contains('hidden')) {
    closeShortcutsModalUI();
    return;
  }
  if (budgetPromptModal && !budgetPromptModal.classList.contains('hidden')) {
    pendingExpenseEntry = null;
    closeModal(budgetPromptModal);
    return;
  }
  if (welcomeModal && !welcomeModal.classList.contains('hidden')) {
    closeModal(welcomeModal);
    return;
  }
  if (budgetDrawer && !budgetDrawer.classList.contains('hidden')) {
    budgetDrawer.classList.add('hidden');
    return;
  }

  // Step 2: If on History / Insights / More, trace back to Home instead of exiting
  if (getCurrentTab() !== 'home') {
    applyTabUI('home', false);
    try {
      if (window.history && window.history.replaceState) {
        window.history.replaceState({ tyrView: 'home', tyrModal: null }, '', window.location.pathname);
      }
    } catch {
      /* ignore */
    }
  }
  // Step 3: Already on Home with no modals open — allow natural exit on next back gesture
});

onEl(tabbar, 'click', (e) => {
  const btn = e.target.closest('.mobile-tab');
  if (btn) setTab(btn.dataset.tab, true, false);
});

onEl(recentSeeAllBtn, 'click', () => setTab('transactions', true, false));

function isKeyboardField(el) {
  if (!el || !el.tagName) return false;
  if (el.closest('.modal-backdrop')) return false;
  if (el.tagName === 'TEXTAREA') return true;
  if (el.tagName !== 'INPUT') return false;
  return KEYBOARD_INPUT_TYPES.includes((el.getAttribute('type') || 'text').toLowerCase());
}

function syncKeyboardState() {
  const open = isKeyboardField(document.activeElement);
  document.body.classList.toggle('mtab-kb-open', open);
  if (typeof syncVisualViewportKeyboard === 'function') {
    syncVisualViewportKeyboard();
  }
}

document.addEventListener('focusin', syncKeyboardState);
document.addEventListener('focusout', () => setTimeout(syncKeyboardState, 60));

let isSpendUtilitiesOpen = false;

function getMoreItems() {
  const scCount = (appData.shortcuts || []).length;
  const recCount = (appData.recurring || []).length;
  const capsCount = Object.keys(appData.categoryCaps || {}).length;
  const soundOn = SoundService.isEnabled();
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const driveTag = StorageService.accessToken
    ? 'Synced'
    : StorageService.isDriveOptedIn()
      ? 'Tap to sync'
      : 'Local only';

  return [
    {
      icon: 'cloud',
      title: 'Google Drive Sync',
      desc: 'Back up and sync a single private expense.json file',
      tag: driveTag,
      action: handleDriveSyncClick
    },
    {
      id: 'spendUtilities',
      expandable: true,
      panelId: 'spendUtilitiesSubpanel',
      icon: 'sliders',
      title: 'Spend Utilities',
      desc: 'Shortcuts, monthly fixed bills & category caps',
      tag: '3 tools',
      children: [
        {
          icon: 'bolt',
          title: 'Shortcuts',
          desc: 'Add, edit, or quick-log saved expenses',
          tag: String(scCount),
          action: () => openShortcutsModal(false)
        },
        {
          icon: 'repeat',
          title: 'Monthly Fixed Bills',
          desc: 'Rent, Wi-Fi & recurring monthly bills',
          tag: String(recCount),
          action: openRecurringModal
        },
        {
          icon: 'gridCaps',
          title: 'Category Monthly Caps',
          desc: 'Set spending caps per category with alert bars',
          tag: String(capsCount),
          action: openCategoryCapsModal
        }
      ]
    },
    {
      icon: 'download',
      title: 'Backup & Restore',
      desc: 'JSON snapshot backup, restore & CSV export',
      tag: '4 options',
      action: openBackupHubModal
    },
    {
      icon: isDark ? 'sun' : 'moon',
      title: 'Appearance',
      desc: 'Switch between Champagne Gold & Deep Espresso contrast',
      tag: isDark ? 'Dark' : 'Light',
      action: handleToggleTheme
    },
    {
      icon: soundOn ? 'volumeOn' : 'volumeOff',
      title: 'Sound Effects',
      desc: 'Audio feedback when adding or spending',
      tag: soundOn ? 'On' : 'Off',
      action: handleToggleSound
    },
    {
      icon: 'spark',
      title: 'Fun Audio Edition',
      desc: 'Switch to reaction-sound version',
      action: openFunEditionWarning
    },
    {
      icon: 'info',
      title: 'App Info & Diagnostics',
      desc: 'Schema health, offline cache & rollback controls',
      action: () => {
        updateDiagnosticsReadout();
        openModalWithFocus(welcomeModal, closeWelcomeBtn);
      }
    }
  ];
}

function renderMoreList() {
  if (!moreList) return;
  clearEl(moreList);
  const items = getMoreItems();
  const frag = document.createDocumentFragment();

  items.forEach((item, i) => {
    const titleChildren = [item.title];
    if (item.tag) {
      titleChildren.push(createEl('span', { cls: 'more-tag', text: item.tag }));
    }

    if (item.expandable && Array.isArray(item.children)) {
      const expanded = Boolean(isSpendUtilitiesOpen);
      const panelId = item.panelId || `moreSubpanel_${i}`;

      const triggerBtn = createEl(
        'button',
        {
          type: 'button',
          cls: 'more-row more-row-expandable',
          dataset: { moreIndex: i, moreExpandable: item.id || String(i) },
          attrs: {
            'aria-expanded': expanded ? 'true' : 'false',
            'aria-controls': panelId
          }
        },
        [
          createEl('span', { cls: 'more-icon' }, createSvg(item.icon, '')),
          createEl('span', { cls: 'more-text' }, [
            createEl('span', { cls: 'more-title' }, titleChildren),
            createEl('span', { cls: 'more-desc', text: item.desc })
          ]),
          createEl('span', { cls: 'more-chevron' }, createSvg('arrowDown', ''))
        ]
      );

      const subRows = item.children.map((sub, subIdx) => {
        const subTitleChildren = [sub.title];
        if (sub.tag) {
          subTitleChildren.push(createEl('span', { cls: 'more-tag', text: sub.tag }));
        }
        return createEl(
          'button',
          {
            type: 'button',
            cls: 'more-subrow',
            dataset: { moreIndex: i, moreSubIndex: subIdx }
          },
          [
            createEl('span', { cls: 'more-icon' }, createSvg(sub.icon, '')),
            createEl('span', { cls: 'more-text' }, [
              createEl('span', { cls: 'more-title' }, subTitleChildren),
              createEl('span', { cls: 'more-desc', text: sub.desc })
            ]),
            createEl('span', { cls: 'more-chevron' }, createSvg('chevron', ''))
          ]
        );
      });

      const subPanel = createEl(
        'div',
        {
          cls: `more-subpanel${expanded ? ' is-open' : ''}`,
          attrs: {
            id: panelId,
            'aria-hidden': expanded ? 'false' : 'true'
          }
        },
        subRows
      );

      frag.appendChild(createEl('div', { cls: 'more-group' }, [triggerBtn, subPanel]));
      return;
    }

    const row = createEl(
      'button',
      { type: 'button', cls: 'more-row', dataset: { moreIndex: i } },
      [
        createEl('span', { cls: 'more-icon' }, createSvg(item.icon, '')),
        createEl('span', { cls: 'more-text' }, [
          createEl('span', { cls: 'more-title' }, titleChildren),
          createEl('span', { cls: 'more-desc', text: item.desc })
        ]),
        createEl('span', { cls: 'more-chevron' }, createSvg('chevron', ''))
      ]
    );
    frag.appendChild(row);
  });

  moreList.appendChild(frag);
}

onEl(moreList, 'click', (e) => {
  const subRow = e.target.closest('.more-subrow');
  if (subRow) {
    const items = getMoreItems();
    const parentItem = items[Number(subRow.dataset.moreIndex)];
    const subItem =
      parentItem && Array.isArray(parentItem.children)
        ? parentItem.children[Number(subRow.dataset.moreSubIndex)]
        : null;
    if (subItem && subItem.action) subItem.action();
    return;
  }

  const expandBtn = e.target.closest('.more-row-expandable');
  if (expandBtn) {
    isSpendUtilitiesOpen = !isSpendUtilitiesOpen;
    expandBtn.setAttribute('aria-expanded', isSpendUtilitiesOpen ? 'true' : 'false');
    const panelId = expandBtn.getAttribute('aria-controls');
    const subPanel = panelId ? document.getElementById(panelId) : null;
    if (subPanel) {
      subPanel.classList.toggle('is-open', isSpendUtilitiesOpen);
      subPanel.setAttribute('aria-hidden', isSpendUtilitiesOpen ? 'false' : 'true');
    }
    return;
  }

  const row = e.target.closest('.more-row');
  if (!row) return;
  const items = getMoreItems();
  const item = items[Number(row.dataset.moreIndex)];
  if (item && item.action) item.action();
});

/* ============================================================================
   22. BUILT-IN SELF-TEST SUITE & SERVICE WORKER REGISTRATION
   ============================================================================ */
const AppSelfTest = {
  run() {
    try {
      // T1: Strict numeric, date & bidi/control sanitization
      if (parseStrictAmount('120abc') !== null || parseStrictAmount('1e5') !== null) {
        throw new Error('Strict numeric parser failed');
      }
      if (parseStrictAmount('0.01') !== 0.01 || isValidIsoDate('0001-01-01')) {
        throw new Error('Bounds check failed');
      }
      if (sanitizeText('Tea\u202E\x07', 40) !== 'Tea') {
        throw new Error('Control/bidi sanitizer failed');
      }

      // T2: CSV formula guard & integer paise math
      const csvCell = sanitizeCsvCell('\n=SUM(A1:A2)');
      if (!csvCell.startsWith(`"'`)) throw new Error('CSV formula guard failed');
      if (fromPaise(toPaise(0.1) + toPaise(0.2)) !== 0.3) {
        throw new Error('Paise precision check failed');
      }

      // T3: Safe DOM node escaping (zero script execution)
      const testRow = buildTransactionRowNode({
        id: 99,
        amount: 50,
        category: 'Food',
        mode: 'Cash',
        date: '2026-10-10',
        note: '<img src=x onerror=alert(1)>'
      });
      if (testRow.querySelector('img')) throw new Error('DOM XSS guard failed');

      // T4: Exact sound paths check
      const expectedSounds = ['sounds/added.mp3', 'sounds/deducted.mp3', 'sounds/orange.mp3', 'sounds/red.mp3'];
      const actualSounds = Object.values(SoundService.FILES);
      if (expectedSounds.some((s) => !actualSounds.includes(s))) {
        throw new Error('Sound file map mismatch');
      }

      // T5: Shortcut order preservation during Drive push merge
      const localState = {
        ...StorageService.emptyState(),
        shortcuts: [
          { id: 2, amount: 20, category: 'Food', mode: 'Cash', note: 'Tea', updatedAt: 100 },
          { id: 1, amount: 50, category: 'Travel', mode: 'Cash', note: 'Auto', updatedAt: 100 }
        ]
      };
      const staleCloud = {
        ...StorageService.emptyState(),
        shortcuts: [
          { id: 1, amount: 50, category: 'Travel', mode: 'Cash', note: 'Auto', updatedAt: 100 },
          { id: 2, amount: 20, category: 'Food', mode: 'Cash', note: 'Tea', updatedAt: 100 }
        ]
      };
      const mergedPush = StorageService.mergeSnapshots(localState, staleCloud, { preferOrder: 'base' });
      if (mergedPush.shortcuts[0].id !== 2) throw new Error('Shortcut order preservation failed');

      // T6: Timestamp clamp, rollover & MoM analytics
      const futureSample = StorageService.unpackData({
        b: { '2026-10': 3000, '2026-11': 2000 },
        bt: { '2026-10': 1e300, invalid: 'bad' },
        cc: { Food: 1500 },
        e: [
          { i: 101, a: 500, c: 'Food', m: 'Cash', d: '2026-10-15', n: 'Test', u: 1e300 },
          { i: 102, a: 800, c: 'Food', m: 'UPI Lite', d: '2026-11-10', n: 'Test2' }
        ]
      });
      if (futureSample.expenses[0].updatedAt > Date.now() + AppConfig.MAX_FUTURE_SKEW_MS) {
        throw new Error('Timestamp clamp check failed');
      }
      const metricsNov = AnalyticsEngine.calculateMonthMetrics('2026-11', futureSample);
      if (metricsNov.rolloverIn !== 2500 || metricsNov.remainingBalance !== 3700) {
        throw new Error('Rollover math check failed');
      }
      const momNov = AnalyticsEngine.calculateMoMComparison('2026-11', futureSample);
      if (momNov.pctChange !== 60 || momNov.topCat !== 'Food') {
        throw new Error('MoM analytics check failed');
      }

      // T7: Timestamp 12h/24h conversion, same-day reverse-chronological sort & legacy row safety
      if (time12To24Hour('02:45 PM') !== '14:45' || time24To12Hour('14:45') !== '02:45 PM') {
        throw new Error('Time 12h/24h conversion failed');
      }
      const sameDaySample = StorageService.unpackData({
        e: [
          { i: 1765338300000001, a: 40, c: 'Food', m: 'Cash', d: '2026-12-10' },
          { i: 201, a: 30, c: 'Food', m: 'Cash', d: '2026-12-10', tm: '09:15 AM', ts: new Date('2026-12-10T09:15:00').getTime() },
          { i: 202, a: 80, c: 'Food', m: 'UPI Lite', d: '2026-12-10', tm: '07:40 PM', ts: new Date('2026-12-10T19:40:00').getTime() },
          { i: 203, a: 50, c: 'Travel', m: 'Cash', d: '2026-12-09' }
        ]
      });
      const decList = AnalyticsEngine.getMonthExpenses('2026-12', sameDaySample);
      if (decList[0].id !== 202 || decList[1].id !== 201 || decList[2].id !== 1765338300000001) {
        throw new Error('Same-day timestamp sorting failed');
      }
      const legacyRow = buildTransactionRowNode(sameDaySample.expenses[2]);
      if (legacyRow.textContent.includes('undefined')) {
        throw new Error('Legacy row undefined check failed');
      }

      // T8: Split / Lent accounting, pack/unpack round-trip & Under-Limit Streak
      const lentPackSample = StorageService.unpackData(
        JSON.parse(
          StorageService.packData({
            ...StorageService.emptyState(),
            budgets: { '2026-10': 3000 },
            expenses: [
              {
                id: 301,
                amount: 200,
                category: 'Food',
                mode: 'UPI Lite',
                date: '2026-10-12',
                note: 'Dinner split',
                updatedAt: Date.now(),
                isLent: true,
                lentAmount: 150,
                lentTo: 'Rahul',
                settled: false,
                settledAt: null
              },
              {
                id: 302,
                amount: 120,
                category: 'Travel',
                mode: 'Cash',
                date: '2026-10-11',
                note: 'Metro',
                updatedAt: Date.now()
              }
            ]
          })
        )
      );
      const unpackedLent = lentPackSample.expenses.find((x) => x.id === 301);
      if (
        !unpackedLent ||
        !unpackedLent.isLent ||
        unpackedLent.lentAmount !== 150 ||
        unpackedLent.lentTo !== 'Rahul' ||
        unpackedLent.settled !== false
      ) {
        throw new Error('Split/Lent pack/unpack failed');
      }
      const metricsBeforeSettle = AnalyticsEngine.calculateMonthMetrics('2026-10', lentPackSample);
      if (
        metricsBeforeSettle.spentThisMonth !== 320 ||
        metricsBeforeSettle.personalSpentThisMonth !== 170 ||
        metricsBeforeSettle.remainingBalance !== 2680
      ) {
        throw new Error('Unsettled lent wallet vs personal math failed');
      }
      unpackedLent.settled = true;
      unpackedLent.settledAt = Date.now();
      AnalyticsEngine.invalidate();
      const metricsAfterSettle = AnalyticsEngine.calculateMonthMetrics('2026-10', lentPackSample);
      if (
        metricsAfterSettle.spentThisMonth !== 170 ||
        metricsAfterSettle.remainingBalance !== 2830
      ) {
        throw new Error('Settled lent refund math failed');
      }

      const streakSample = {
        ...StorageService.emptyState(),
        expenses: [
          {
            id: 401,
            amount: 200,
            category: 'Food',
            mode: 'Cash',
            date: getLocalDateISOByOffset(0),
            note: 'Covered friend',
            updatedAt: Date.now(),
            isLent: true,
            lentAmount: 150,
            lentTo: 'Rahul',
            settled: false,
            settledAt: null
          },
          {
            id: 402,
            amount: 80,
            category: 'Travel',
            mode: 'Cash',
            date: getLocalDateISOByOffset(1),
            note: 'Bus',
            updatedAt: Date.now()
          },
          {
            id: 403,
            amount: 40,
            category: 'Food',
            mode: 'Cash',
            date: getLocalDateISOByOffset(2),
            note: 'Tea',
            updatedAt: Date.now()
          }
        ]
      };
      const streakCheck = AnalyticsEngine.calculateUnderLimitStreak(streakSample, toPaise(100));
      if (streakCheck.streak !== 3) {
        throw new Error('Under-limit streak calculation failed');
      }

      // T9: v12 SMS/UPI parser, CSV formula prefixes & APP_META
      const smsTest = parseIndianSmsOrUpi(
        'Rs.1,250.50 debited from A/c XX1234 on 05-12-26 to Swiggy via UPI Ref 987654321'
      );
      if (
        smsTest.amount !== 1250.5 ||
        smsTest.txType !== 'debit' ||
        smsTest.mode !== 'Bank Account' ||
        smsTest.date !== '2026-12-05' ||
        !smsTest.merchant.toLowerCase().includes('swiggy')
      ) {
        throw new Error('SMS/UPI parser check failed');
      }
      const creditTest = parseIndianSmsOrUpi('INR 200 credited to your account from Amazon Refund');
      if (creditTest.txType !== 'credit' || creditTest.amount !== 200) {
        throw new Error('SMS credit detection failed');
      }
      if (!sanitizeCsvCell('\t=1+1').startsWith(`"'`) || !sanitizeCsvCell('@SUM(A1)').startsWith(`"'`)) {
        throw new Error('Extended CSV formula guard failed');
      }
      if (!getCsvMetaCommentLine().includes(APP_META.version)) {
        throw new Error('APP_META CSV header check failed');
      }

      // T10: PhonePe privacy scrubbing & 4-field allowlist check
      const rawPhonePe =
        'Paid Rs.245.50 to Chai Point merchant@ybl via PhonePe at 06:30 PM from A/c XX4321 UTR 412345678901 Ph 9876543210';
      const scrubbedCheck = redactSensitiveReceiptText(rawPhonePe);
      if (
        scrubbedCheck.includes('@ybl') ||
        scrubbedCheck.includes('XX4321') ||
        scrubbedCheck.includes('412345678901') ||
        scrubbedCheck.includes('9876543210')
      ) {
        throw new Error('Privacy redaction pass failed');
      }
      const allow4 = extractAllowlistedReceiptFields(rawPhonePe, true);
      if (
        allow4.price !== 245.5 ||
        allow4.mode !== 'Bank Account' ||
        allow4.time24 !== '18:30' ||
        !allow4.name.toLowerCase().includes('chai point')
      ) {
        throw new Error('4-field receipt allowlist extraction failed');
      }

      AnalyticsEngine.invalidate();
      Diagnostics.selfTestStatus = 'Passed (14/14)';
      return true;
    } catch (err) {
      AnalyticsEngine.invalidate();
      Diagnostics.recordError('SelfTest', err);
      Diagnostics.selfTestStatus = `Failed (${err.message})`;
      return false;
    }
  }
};

function registerOfflineServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    Diagnostics.swStatus = 'Unsupported';
    return;
  }
  if (
    window.location.protocol !== 'https:' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
  ) {
    Diagnostics.swStatus = 'Requires HTTPS';
    return;
  }
  navigator.serviceWorker
    .register('./sw.js')
    .then(() => {
      Diagnostics.swStatus = 'Active (Offline Ready)';
      updateDiagnosticsReadout();
    })
    .catch((err) => {
      Diagnostics.recordError('ServiceWorker', err);
      Diagnostics.swStatus = 'Registration paused';
    });
}

/* ============================================================================
   22B. v12 FEATURES — APP METADATA, HOME EXPORT, SMS/UPI PARSER & SHARE TARGET
   ============================================================================ */
const SHARE_TARGET_DB = 'tyr-share-target-db';
const SHARE_TARGET_STORE = 'pending';
const SHARE_TARGET_KEY = 'latest';
const MAX_SMS_INPUT_LEN = 2000;
const MAX_RECEIPT_BYTES = 10 * 1024 * 1024; // 10 MB

// Feature 4 DOM
const footerAppMeta = document.getElementById('footerAppMeta');
const aboutAppMeta = document.getElementById('aboutAppMeta');

// Feature 3 DOM
const homeExportSheetBtn = document.getElementById('homeExportSheetBtn');

// Feature 2 DOM (SMS / UPI Parser Modal)
const openSmsParserBtn = document.getElementById('openSmsParserBtn');
const smsParserModal = document.getElementById('smsParserModal');
const closeSmsParserBtn = document.getElementById('closeSmsParserBtn');
const cancelSmsParserBtn = document.getElementById('cancelSmsParserBtn');
const smsPasteClipboardBtn = document.getElementById('smsPasteClipboardBtn');
const smsRawInput = document.getElementById('smsRawInput');
const smsParseBtn = document.getElementById('smsParseBtn');
const smsClearBtn = document.getElementById('smsClearBtn');
const smsParseNotice = document.getElementById('smsParseNotice');
const smsParsedReviewBox = document.getElementById('smsParsedReviewBox');
const smsParsedForm = document.getElementById('smsParsedForm');
const smsParsedAmount = document.getElementById('smsParsedAmount');
const smsParsedCategory = document.getElementById('smsParsedCategory');
const smsParsedMode = document.getElementById('smsParsedMode');
const smsParsedDate = document.getElementById('smsParsedDate');
const smsParsedNote = document.getElementById('smsParsedNote');
const saveSmsParsedBtn = document.getElementById('saveSmsParsedBtn');

// Feature 1 DOM (Shared Receipt Review Modal — 4-Field Allowlist: Name, Price, Time, Mode)
const sharedReceiptModal = document.getElementById('sharedReceiptModal');
const closeSharedReceiptBtn = document.getElementById('closeSharedReceiptBtn');
const cancelSharedReceiptBtn = document.getElementById('cancelSharedReceiptBtn');
const sharedReceiptNotice = document.getElementById('sharedReceiptNotice');
const sharedReceiptPreviewWrap = document.getElementById('sharedReceiptPreviewWrap');
const sharedReceiptPreviewImg = document.getElementById('sharedReceiptPreviewImg');
const sharedReceiptFileMeta = document.getElementById('sharedReceiptFileMeta');
const sharedReceiptOcrStatus = document.getElementById('sharedReceiptOcrStatus');
const receiptFileInput = document.getElementById('receiptFileInput');
const openImportReceiptBtn = document.getElementById('openImportReceiptBtn');
const sharedReceiptImportBtn = document.getElementById('sharedReceiptImportBtn');
const sharedReceiptFallbackSmsBtn = document.getElementById('sharedReceiptFallbackSmsBtn');
const sharedReceiptQuickAmounts = document.getElementById('sharedReceiptQuickAmounts');
const sharedReceiptForm = document.getElementById('sharedReceiptForm');
const sharedReceiptName = document.getElementById('sharedReceiptName');
const sharedReceiptPrice = document.getElementById('sharedReceiptPrice');
const sharedReceiptTime = document.getElementById('sharedReceiptTime');
const sharedReceiptMode = document.getElementById('sharedReceiptMode');
const sharedReceiptCategory = document.getElementById('sharedReceiptCategory');
const sharedReceiptNote = document.getElementById('sharedReceiptNote');
const saveSharedReceiptBtn = document.getElementById('saveSharedReceiptBtn');

let activeReceiptObjectUrl = null;
let lastParsedSmsTime12 = '';

/* --- Feature 4: Render Created & Last Updated Metadata via safe DOM nodes --- */
function populateAppMetaElement(el, parts) {
  if (!el) return;
  clearEl(el);
  parts.forEach((part, idx) => {
    if (idx > 0) {
      el.appendChild(
        createEl('span', { cls: 'app-meta-sep', attrs: { 'aria-hidden': 'true' }, text: '·' })
      );
    }
    el.appendChild(createEl('span', { cls: 'app-meta-part', text: part }));
  });
}

function renderAppMetadata() {
  const createdStr = formatMetaDateReadable(APP_META.created);
  const updatedStr = formatMetaDateReadable(APP_META.updated);
  const baseParts = [
    `Created: ${createdStr}`,
    `Last Updated: ${updatedStr}`
  ];
  populateAppMetaElement(footerAppMeta, baseParts);
  populateAppMetaElement(aboutAppMeta, [...baseParts, APP_META.version]);
}

/* --- Feature 3: One-Tap Home "Export to Sheet" --- */
onEl(homeExportSheetBtn, 'click', () => {
  const monthExpenses = AnalyticsEngine.getMonthExpenses(activeMonth);
  if (monthExpenses.length === 0) {
    showAppToast(`No expenses recorded in ${formatMonthLabel(activeMonth)}`);
    return;
  }
  downloadExpensesCsv(monthExpenses, activeMonth);
});

/* --- Helper: Set Notice Banner safely via textContent --- */
function setParseNotice(el, message, tone = '') {
  if (!el) return;
  el.classList.remove('is-ok', 'is-warn', 'is-error');
  if (!message) {
    el.textContent = '';
    el.classList.add('hidden');
    return;
  }
  el.textContent = message;
  if (tone) el.classList.add(tone);
  el.classList.remove('hidden');
}

/* --- Helper: Shared Expense Save Routine (SMS & Share Target) --- */
async function commitParsedExpenseEntry({ amount, category, mode, date, note, time12 }) {
  if (!canPerformMutation()) return false;
  const parsedAmt = parseStrictAmount(amount);
  if (parsedAmt === null) {
    showAppToast('Enter a valid amount between ₹0.01 and ₹10,00,00,000');
    return false;
  }
  const safeDate = isValidIsoDate(date) ? date : getTodayISO();
  const safeCat = VALID_CATEGORIES.has(category) ? category : 'Other';
  const safeMode = VALID_MODES.has(mode) ? mode : 'Bank Account';
  const safeNote = sanitizeText(note || '', 60);

  const nowDt = new Date();
  const normTime = normalizeTime12Hour(time12 || '') || formatTime12Hour(nowDt);
  const ts =
    safeDate === getTodayISO() && !time12
      ? nowDt.getTime()
      : buildEpochFromDateAndTime(safeDate, normTime, nowDt.getTime());

  const entry = {
    id: generateNumericId(),
    amount: parsedAmt,
    category: safeCat,
    mode: safeMode,
    date: safeDate,
    time: normTime,
    timestamp: ts,
    note: safeNote,
    updatedAt: nowDt.getTime()
  };

  const entryMonth = safeDate.slice(0, 7);
  const hasMonthBudget = (Number(appData.budgets[entryMonth]) || 0) > 0;
  const reminder = getSavedReminder();
  const hasDeferredThisMonth = reminder && reminder.month === entryMonth;

  if (!hasMonthBudget && !hasDeferredThisMonth) {
    openBudgetPrompt(
      entryMonth,
      `No budget set for ${formatMonthLabel(entryMonth)} yet. Add your monthly budget before recording ${formatINR(parsedAmt)}?`,
      entry
    );
    return true;
  }

  appData.expenses.unshift(entry);
  if (entryMonth !== activeMonth) {
    activeMonth = entryMonth;
    if (activeMonthInput) activeMonthInput.value = activeMonth;
  }

  renderAll({ soundCue: 'deducted', targetYm: entryMonth });
  await StorageService.saveData(appData);
  showAppToast(`Added ${formatINR(entry.amount)} — Undo`, async () => {
    await deleteExpenseById(entry.id, true);
    showAppToast('Expense undone');
  });
  return true;
}

/* --- Feature 2: Zero-Network Indian Bank & UPI SMS Parser (ReDoS-Safe) --- */
const MONTH_NAME_MAP = Object.freeze({
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12
});

function inferCategoryFromMerchant(merchantText) {
  const lower = String(merchantText || '').toLowerCase();
  if (!lower) return 'Food';
  if (/(swiggy|zomato|cafe|coffee|tea|chai|bakery|restaurant|hotel|mess|canteen|dominos|pizza|burger|blinkit|zepto|instamart|dmart|grocery|kirana|food)/.test(lower)) {
    return 'Food';
  }
  if (/(uber|ola|rapido|metro|irctc|redbus|indigo|petrol|fuel|hpcl|bpcl|iocl|auto|cab|bus|train|ticket|fastag|parking)/.test(lower)) {
    return 'Travel';
  }
  if (/(rent|hostel|pg|electricity|bescom|water|wifi|broadband|jiofiber|airtel|actcorp|maintenance)/.test(lower)) {
    return 'Room/Hostel';
  }
  if (/(book|stationery|xerox|print|tuition|course|udemy|coursera|exam|college|university|library|notebook)/.test(lower)) {
    return 'Study';
  }
  if (/(amazon|flipkart|myntra|ajio|nykaa|meesho|decathlon|zudio|mall|store|mart|shop|fashion)/.test(lower)) {
    return 'Shopping';
  }
  return 'Other';
}

function parseDateFromSms(text) {
  // YYYY-MM-DD
  let m = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (m) {
    const iso = `${m[1]}-${String(Number(m[2])).padStart(2, '0')}-${String(Number(m[3])).padStart(2, '0')}`;
    if (isValidIsoDate(iso)) return iso;
  }
  // DD-MM-YYYY or DD/MM/YY
  m = text.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})\b/);
  if (m) {
    const dd = Number(m[1]);
    const mm = Number(m[2]);
    let yy = Number(m[3]);
    if (yy < 100) yy += 2000;
    const iso = `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    if (isValidIsoDate(iso)) return iso;
  }
  // DD-Mon-YY or DD Mon YYYY (e.g. 05-Dec-26, 05 Dec 2026)
  m = text.match(/\b(\d{1,2})[-\s]([A-Za-z]{3,4})[-\s,](\d{2,4})\b/);
  if (m) {
    const mon = MONTH_NAME_MAP[m[2].toLowerCase()];
    if (mon) {
      const dd = Number(m[1]);
      let yy = Number(m[3]);
      if (yy < 100) yy += 2000;
      const iso = `${yy}-${String(mon).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
      if (isValidIsoDate(iso)) return iso;
    }
  }
  return getTodayISO();
}

function parseTimeFromSms(text) {
  const m12 = text.match(/\b(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)\b/i);
  if (m12) {
    return `${String(Number(m12[1])).padStart(2, '0')}:${m12[2]} ${m12[3].toUpperCase()}`;
  }
  const m24 = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/);
  if (m24) {
    return time24To12Hour(`${String(Number(m24[1])).padStart(2, '0')}:${m24[2]}`);
  }
  return '';
}

function cleanMerchantCandidate(raw) {
  if (!raw) return '';
  let s = String(raw)
    .replace(AppConfig.CONTROL_BIDI_RE, ' ')
    .replace(/[\r\n]+/g, ' ')
    .trim();
  // Truncate at common banking trailing markers
  s = s.split(/\b(?:on\s+\d|ref(?:\.|\s|no)|utr|txn|txnid|upi\s*ref|avl\s*bal|avbl\s*bal|bal\s*:|info|not\s+you|call\s+\d|if\s+not|via\s+upi|from\s+a\/c|using\s+upi)\b/i)[0];
  // Strip trailing punctuation, VPA domain noise, or long digit ref codes
  s = s.replace(/\b\d{6,}\b/g, ' ').replace(/^[:\-\s/]+|[:\-\s.,;/]+$/g, '').replace(/\s+/g, ' ').trim();
  return sanitizeText(s, 60);
}

function parseIndianSmsOrUpi(rawInput) {
  // ReDoS guardrail: cap input to 2000 chars before any regex runs
  const safeRaw = String(rawInput ?? '').slice(0, MAX_SMS_INPUT_LEN);
  const text = safeRaw.replace(AppConfig.CONTROL_BIDI_RE, ' ').replace(/\s+/g, ' ').trim();

  if (!text) {
    return {
      amount: null,
      txType: 'unknown',
      merchant: '',
      mode: 'Bank Account',
      category: 'Other',
      date: getTodayISO(),
      time12: ''
    };
  }

  // 1. Amount extraction (₹ / INR / Rs. / Rs)
  let amount = null;
  const amtPatterns = [
    /(?:₹|\brs\.?|\binr)\s*([\d,]+(?:\.\d{1,2})?)/i,
    /([\d,]+(?:\.\d{1,2})?)\s*(?:rs\.?|inr|₹)/i,
    /(?:debited|paid|sent|spent|credited|received)\s+(?:by\s+|with\s+)?(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i
  ];
  for (const re of amtPatterns) {
    const match = text.match(re);
    if (match && match[1]) {
      const cleanedNum = match[1].replace(/,/g, '');
      const parsed = parseStrictAmount(cleanedNum);
      if (parsed !== null) {
        amount = parsed;
        break;
      }
    }
  }

  // 2. Transaction type (debit vs credit/refund)
  const isCredit = /\b(credited|received|refund|refunded|cashback|reversed|deposited)\b/i.test(text);
  const isDebit = /\b(debited|paid|sent|spent|transferred|withdrawn|purchase|deducted|payment\s+of)\b/i.test(text);
  let txType = 'unknown';
  if (isCredit && !isDebit) txType = 'credit';
  else if (isDebit && !isCredit) txType = 'debit';
  else if (isCredit && isDebit) {
    const cIdx = text.search(/\b(credited|received|refund|cashback)\b/i);
    const dIdx = text.search(/\b(debited|paid|sent|spent|transferred|deducted)\b/i);
    txType = cIdx < dIdx ? 'credit' : 'debit';
  }

  // 3. Payment Mode
  let mode = 'Cash';
  if (/\bupi\s*lite\b/i.test(text)) {
    mode = 'UPI Lite';
  } else if (/\b(upi|vpa|phonepe|gpay|google\s*pay|paytm|bhim|cred|amazon\s*pay|fam\s*pay|imps|neft|a\/c|acct|account|bank|card)\b/i.test(text) || /@[a-z]{2,15}\b/i.test(text)) {
    mode = 'Bank Account';
  }

  // 4. Merchant / Payee extraction
  let merchant = '';
  const merchantPatterns = [
    /\b(?:paid\s+to|sent\s+to|transferred\s+to|to\s+vpa|vpa)\s+([^.,;\n]{2,65})/i,
    /\bUPI\/([A-Za-z0-9_.\-\s@]{2,55})/i,
    /\b(?:to|at)\s+([A-Za-z][A-Za-z0-9&'_.\-\s@]{1,60})/i,
    /\bvia\s+([A-Za-z][A-Za-z0-9&'_.\-\s]{1,40})/i
  ];
  for (const re of merchantPatterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const candidate = cleanMerchantCandidate(m[1]);
      if (candidate && !/^(upi|imps|neft|bank|account|a\/c|your|the)$/i.test(candidate)) {
        merchant = candidate;
        break;
      }
    }
  }

  // 5. Date & Time
  const date = parseDateFromSms(text);
  const time12 = parseTimeFromSms(text);
  const category = inferCategoryFromMerchant(merchant || text);

  return { amount, txType, merchant, mode, category, date, time12 };
}

function resetSmsParserUI() {
  lastParsedSmsTime12 = '';
  if (smsRawInput) smsRawInput.value = '';
  if (smsParsedAmount) smsParsedAmount.value = '';
  if (smsParsedNote) smsParsedNote.value = '';
  if (smsParsedDate) smsParsedDate.value = getTodayISO();
  if (smsParsedMode) smsParsedMode.value = 'Bank Account';
  if (smsParsedCategory) smsParsedCategory.value = 'Food';
  if (smsParsedReviewBox) smsParsedReviewBox.classList.add('hidden');
  if (saveSmsParsedBtn) saveSmsParsedBtn.disabled = true;
  setParseNotice(smsParseNotice, '');
}

function openSmsParserModal() {
  if (!smsParserModal) return;
  resetSmsParserUI();
  openModalWithFocus(smsParserModal, smsPasteClipboardBtn || smsRawInput);
}

function closeSmsParserModal() {
  closeModal(smsParserModal);
  resetSmsParserUI();
}

function runSmsParseAndPopulate(rawText) {
  const trimmed = String(rawText ?? '').slice(0, MAX_SMS_INPUT_LEN).trim();
  if (!trimmed) {
    setParseNotice(smsParseNotice, 'Paste an SMS or UPI notification first.', 'is-warn');
    if (smsParsedReviewBox) smsParsedReviewBox.classList.add('hidden');
    if (saveSmsParsedBtn) saveSmsParsedBtn.disabled = true;
    return;
  }

  const parsed = parseIndianSmsOrUpi(trimmed);
  lastParsedSmsTime12 = parsed.time12 || '';

  if (smsParsedAmount) smsParsedAmount.value = parsed.amount !== null ? String(parsed.amount) : '';
  if (smsParsedCategory) smsParsedCategory.value = VALID_CATEGORIES.has(parsed.category) ? parsed.category : 'Other';
  if (smsParsedMode) smsParsedMode.value = VALID_MODES.has(parsed.mode) ? parsed.mode : 'Bank Account';
  if (smsParsedDate) smsParsedDate.value = parsed.date || getTodayISO();
  if (smsParsedNote) smsParsedNote.value = parsed.merchant || '';

  if (smsParsedReviewBox) smsParsedReviewBox.classList.remove('hidden');
  if (saveSmsParsedBtn) saveSmsParsedBtn.disabled = false;

  if (parsed.txType === 'credit') {
    setParseNotice(
      smsParseNotice,
      'Warning: This message looks like a credit or refund. Confirm before logging as an expense.',
      'is-warn'
    );
  } else if (parsed.amount === null) {
    setParseNotice(
      smsParseNotice,
      'Could not detect an amount automatically. Enter the amount below and review before saving.',
      'is-warn'
    );
  } else {
    const modeLabel = parsed.mode === 'Cash' ? 'Cash (confirm below)' : parsed.mode;
    setParseNotice(
      smsParseNotice,
      `Detected ${formatINR(parsed.amount)} via ${modeLabel}. Review details before saving.`,
      'is-ok'
    );
  }
}

onEl(openSmsParserBtn, 'click', openSmsParserModal);
bindSingleTapAction(closeSmsParserBtn, 'sms:close', closeSmsParserModal);
bindSingleTapAction(cancelSmsParserBtn, 'sms:cancel', closeSmsParserModal);

onEl(smsPasteClipboardBtn, 'click', async () => {
  try {
    if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
      throw new Error('Clipboard API unavailable');
    }
    const clipText = await navigator.clipboard.readText();
    const capped = String(clipText || '').slice(0, MAX_SMS_INPUT_LEN);
    if (!capped.trim()) {
      setParseNotice(smsParseNotice, 'Clipboard is empty. Paste the SMS text manually below.', 'is-warn');
      if (smsRawInput) smsRawInput.focus();
      return;
    }
    if (smsRawInput) smsRawInput.value = capped;
    runSmsParseAndPopulate(capped);
  } catch {
    setParseNotice(
      smsParseNotice,
      'Clipboard access was blocked by the browser. Paste the message into the box below.',
      'is-warn'
    );
    if (smsRawInput) smsRawInput.focus();
  }
});

bindSingleTapAction(smsParseBtn, 'sms:parse', () => {
  runSmsParseAndPopulate(smsRawInput ? smsRawInput.value : '');
});

bindSingleTapAction(smsClearBtn, 'sms:clear', () => {
  resetSmsParserUI();
  if (smsRawInput) smsRawInput.focus();
});

onEl(smsRawInput, 'paste', () => {
  setTimeout(() => {
    if (smsRawInput && smsRawInput.value.trim()) {
      runSmsParseAndPopulate(smsRawInput.value);
    }
  }, 40);
});

onEl(smsParsedForm, 'submit', (e) => {
  e.preventDefault();
  if (saveSmsParsedBtn) saveSmsParsedBtn.click();
});

bindSingleTapAction(saveSmsParsedBtn, 'sms:save', async () => {
  const ok = await commitParsedExpenseEntry({
    amount: smsParsedAmount ? smsParsedAmount.value : '',
    category: smsParsedCategory ? smsParsedCategory.value : 'Other',
    mode: smsParsedMode ? smsParsedMode.value : 'Bank Account',
    date: smsParsedDate ? smsParsedDate.value : getTodayISO(),
    note: smsParsedNote ? smsParsedNote.value : '',
    time12: lastParsedSmsTime12
  });
  if (ok) {
    closeSmsParserModal();
  }
});

/* --- Feature 1: PhonePe Share Receipt Intake (Local OCR + Privacy Scrub + Guaranteed Cleanup) --- */
const LOCAL_OCR_TIMEOUT_MS = 45000; // cold share launch also has to download the OCR engine
let receiptSessionId = 0; // bumps on every open/close so a stale OCR run cannot fill a newer form
let receiptOcrInFlight = false;

function hasPendingSharedParam() {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('shared') === '1';
  } catch {
    return false;
  }
}

function clearSharedQueryParam() {
  try {
    if (window.history && window.history.replaceState) {
      window.history.replaceState(
        { tyrView: 'home', tyrModal: null },
        '',
        window.location.pathname
      );
    }
  } catch {
    /* ignore */
  }
}

function revokeReceiptObjectUrl() {
  if (activeReceiptObjectUrl) {
    try {
      URL.revokeObjectURL(activeReceiptObjectUrl);
    } catch {
      /* ignore */
    }
    activeReceiptObjectUrl = null;
  }
  if (sharedReceiptPreviewImg) {
    sharedReceiptPreviewImg.removeAttribute('src');
  }
}

function setReceiptOcrStatus(message, isWarn = false) {
  if (!sharedReceiptOcrStatus) return;
  sharedReceiptOcrStatus.classList.remove('is-warn');
  if (!message) {
    sharedReceiptOcrStatus.textContent = '';
    sharedReceiptOcrStatus.classList.add('hidden');
    return;
  }
  sharedReceiptOcrStatus.textContent = message;
  if (isWarn) sharedReceiptOcrStatus.classList.add('is-warn');
  sharedReceiptOcrStatus.classList.remove('hidden');
}

function isAllowedReceiptBlob(blob) {
  if (!blob || typeof blob !== 'object') return false;
  const size = Number(blob.size) || 0;
  const mime = typeof blob.type === 'string' ? blob.type.trim().toLowerCase() : '';
  if (size <= 0 || size > MAX_RECEIPT_BYTES) return false;
  if (!mime.startsWith('image/') || mime.includes('svg')) return false;
  return true;
}

function reconstructReceiptBlob(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const mime = typeof payload.fileType === 'string' ? payload.fileType.trim().toLowerCase() : 'image/jpeg';
  if (!mime.startsWith('image/') || mime.includes('svg')) return null;

  if (payload.fileBuffer instanceof ArrayBuffer && payload.fileBuffer.byteLength > 0 && payload.fileBuffer.byteLength <= MAX_RECEIPT_BYTES) {
    const blob = new Blob([payload.fileBuffer], { type: mime });
    return isAllowedReceiptBlob(blob) ? blob : null;
  }
  if (payload.fileBlob && isAllowedReceiptBlob(payload.fileBlob)) {
    return payload.fileBlob;
  }
  return null;
}

function openShareTargetDb() {
  return new Promise((resolve, reject) => {
    try {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(SHARE_TARGET_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SHARE_TARGET_STORE)) {
          db.createObjectStore(SHARE_TARGET_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IDB open error'));
    } catch (err) {
      reject(err);
    }
  });
}

async function clearPendingSharePayload() {
  let db = null;
  try {
    db = await openShareTargetDb();
    await new Promise((resolve) => {
      try {
        const tx = db.transaction(SHARE_TARGET_STORE, 'readwrite');
        tx.objectStore(SHARE_TARGET_STORE).delete(SHARE_TARGET_KEY);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  } catch {
    /* ignore cleanup failure */
  } finally {
    if (db) {
      try { db.close(); } catch { /* ignore */ }
    }
  }
}

async function consumePendingSharePayload() {
  let db = null;
  let found = null;
  try {
    db = await openShareTargetDb();
    found = await new Promise((resolve) => {
      try {
        const tx = db.transaction(SHARE_TARGET_STORE, 'readwrite');
        const store = tx.objectStore(SHARE_TARGET_STORE);
        const getReq = store.get(SHARE_TARGET_KEY);
        let result = null;
        getReq.onsuccess = () => {
          result = getReq.result || null;
          try {
            store.delete(SHARE_TARGET_KEY);
          } catch {
            /* ignore */
          }
        };
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => resolve(result);
      } catch {
        resolve(null);
      }
    });
    return found;
  } catch (err) {
    Diagnostics.recordError('ShareTargetIDB', err);
    return null;
  } finally {
    if (db) {
      try { db.close(); } catch { /* ignore */ }
    }
    await clearPendingSharePayload();
  }
}

let _tesseractLoadPromise = null;

function loadTesseractClient() {
  if (typeof window.Tesseract !== 'undefined' && window.Tesseract && typeof window.Tesseract.createWorker === 'function') {
    return Promise.resolve(window.Tesseract);
  }
  if (_tesseractLoadPromise) return _tesseractLoadPromise;
  _tesseractLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = () => {
      if (window.Tesseract && typeof window.Tesseract.createWorker === 'function') {
        resolve(window.Tesseract);
      } else {
        _tesseractLoadPromise = null;
        reject(new Error('Tesseract unavailable after load'));
      }
    };
    script.onerror = () => {
      _tesseractLoadPromise = null;
      reject(new Error('Failed to load local OCR engine'));
    };
    document.head.appendChild(script);
  });
  return _tesseractLoadPromise;
}

function yieldUiFrame() {
  return new Promise((resolve) => {
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 0);
    }
  });
}

/* Resize to 900px wide max (never upscale), keeping the FULL receipt height. */
function drawReceiptCanvas(bitmap, filter) {
  const srcW = bitmap.width || 1;
  const srcH = bitmap.height || 1;
  const scale = Math.min(1, 900 / srcW);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(srcW * scale));
  canvas.height = Math.max(1, Math.round(srcH * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (filter) ctx.filter = filter;
  ctx.drawImage(bitmap, 0, 0, srcW, srcH, 0, 0, canvas.width, canvas.height);
  ctx.filter = 'none';
  return canvas;
}

/* Fallback order: filtered resize -> plain resize -> original blob. Never throws. */
async function preprocessReceiptImageToCanvas(imageBlob) {
  let bitmap = null;
  try {
    if (typeof createImageBitmap !== 'function') return imageBlob;
    bitmap = await createImageBitmap(imageBlob);

    try {
      // Sample one background corner pixel to detect dark-mode receipts
      let isDarkBg = false;
      try {
        const probe = document.createElement('canvas');
        probe.width = 4;
        probe.height = 4;
        const probeCtx = probe.getContext('2d', { willReadFrequently: true });
        if (probeCtx) {
          probeCtx.drawImage(bitmap, 0, 0, Math.min(16, bitmap.width), Math.min(16, bitmap.height), 0, 0, 4, 4);
          const px = probeCtx.getImageData(2, 2, 1, 1).data;
          isDarkBg = 0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2] < 128;
        }
      } catch {
        isDarkBg = false;
      }
      return drawReceiptCanvas(
        bitmap,
        isDarkBg ? 'invert(1) grayscale(1) contrast(1.2)' : 'grayscale(1) contrast(1.2)'
      );
    } catch {
      return drawReceiptCanvas(bitmap, '');
    }
  } catch {
    return imageBlob;
  } finally {
    if (bitmap && typeof bitmap.close === 'function') {
      try { bitmap.close(); } catch { /* ignore */ }
    }
  }
}

function describeOcrError(err) {
  const raw = err && err.message ? err.message : String(err || 'unknown error');
  return sanitizeText(raw.replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' '), 60) || 'unknown error';
}

/*
 * The English OCR model has no reliable rupee sign: it reads it as 2, 3, ¥, F, Z, $ and so on,
 * so "₹34" becomes "234" or "334". Text alone cannot fix that, so check the glyph's shape.
 * Rupee = full top bar + second bar just below + a bottom tail that sits to the right.
 */
function findInkRuns(image) {
  const { data, width, height } = image;
  const lum = new Float32Array(width * height);
  let min = 255;
  let max = 0;
  for (let i = 0; i < lum.length; i++) {
    lum[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    if (lum[i] < min) min = lum[i];
    if (lum[i] > max) max = lum[i];
  }
  if (max - min < 40) return null;
  const mid = (min + max) / 2;
  let dark = 0;
  for (let i = 0; i < lum.length; i++) if (lum[i] < mid) dark++;
  const inkIsDark = dark < lum.length / 2;
  const ink = (x, y) => (lum[y * width + x] < mid) === inkIsDark;

  const runs = [];
  let start = -1;
  for (let x = 0; x <= width; x++) {
    let hasInk = false;
    for (let y = 0; x < width && y < height && !hasInk; y++) hasInk = ink(x, y);
    if (hasInk && start < 0) start = x;
    if (!hasInk && start >= 0) {
      let top = height;
      let bottom = -1;
      for (let y = 0; y < height; y++) {
        for (let cx = start; cx < x; cx++) {
          if (ink(cx, y)) {
            if (y < top) top = y;
            bottom = y;
            break;
          }
        }
      }
      runs.push({ x0: start, x1: x, y0: top, y1: bottom + 1 });
      start = -1;
    }
  }
  return { runs, ink };
}

const GLYPH_COLS = 20;
const GLYPH_ROWS = 28;
let glyphTemplates = null;

/* Shrinks one inked glyph to a fixed grid so shapes of any size can be compared. */
function glyphGrid(run, ink) {
  const w = run.x1 - run.x0;
  const h = run.y1 - run.y0;
  const grid = new Float32Array(GLYPH_COLS * GLYPH_ROWS);
  for (let row = 0; row < GLYPH_ROWS; row++) {
    for (let col = 0; col < GLYPH_COLS; col++) {
      let hit = 0;
      for (let sy = 0; sy < 3; sy++) {
        for (let sx = 0; sx < 3; sx++) {
          const x = run.x0 + Math.floor(((col + (sx + 0.5) / 3) / GLYPH_COLS) * w);
          const y = run.y0 + Math.floor(((row + (sy + 0.5) / 3) / GLYPH_ROWS) * h);
          if (ink(x, y)) hit++;
        }
      }
      grid[row * GLYPH_COLS + col] = hit / 9;
    }
  }
  return { grid, ratio: w / h };
}

function getGlyphTemplates() {
  if (glyphTemplates) return glyphTemplates;
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const list = [];
  for (const family of ['sans-serif', 'Roboto', 'Inter', 'Arial']) {
    for (const weight of [400, 700]) {
      for (const char of '₹0123456789') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, 160, 160);
        ctx.fillStyle = '#000000';
        ctx.font = `${weight} 96px ${family}, sans-serif`;
        ctx.fillText(char, 30, 120);
        const found = findInkRuns(ctx.getImageData(0, 0, 160, 160));
        if (!found || !found.runs.length) continue;
        list.push({ char, ...glyphGrid(found.runs[0], found.ink) });
      }
    }
  }
  glyphTemplates = list;
  return list;
}

/* True when the glyph looks more like a rupee sign than like any digit. */
function isRupeeShape(run, ink) {
  const w = run.x1 - run.x0;
  const h = run.y1 - run.y0;
  if (w < 5 || h < 12 || w > h * 1.1) return false;
  const glyph = glyphGrid(run, ink);
  let rupee = 0;
  let digit = 0;
  for (const t of getGlyphTemplates()) {
    let diff = 0;
    for (let i = 0; i < glyph.grid.length; i++) diff += Math.abs(glyph.grid[i] - t.grid[i]);
    const score = 1 - diff / glyph.grid.length - 0.25 * Math.abs(glyph.ratio - t.ratio);
    if (t.char === '₹') rupee = Math.max(rupee, score);
    else digit = Math.max(digit, score);
  }
  return rupee > digit + 0.015;
}

/* Rewrites only amount-like words whose first glyph really is a rupee sign. */
function restoreRupeeSigns(data, source) {
  const text = String((data && data.text) || '');
  if (!data || !Array.isArray(data.words) || !source || typeof source.getContext !== 'function') {
    return text;
  }
  try {
    const ctx = source.getContext('2d');
    let out = '';
    let cursor = 0;
    for (const word of data.words) {
      const raw = String((word && word.text) || '');
      const at = raw ? text.indexOf(raw, cursor) : -1;
      if (at < 0) continue;
      if (!/^[^\d\s]?\d[\d,]*(?:\.\d{1,2})?$/.test(raw) || !word.bbox) continue;
      const lineEnd = text.indexOf('\n', at);
      const line = text.slice(text.lastIndexOf('\n', at) + 1, lineEnd < 0 ? text.length : lineEnd);
      if (RECEIPT_DATE_LINE_RE.test(line)) continue;
      const { x0, y0, x1, y1 } = word.bbox;
      if (x1 <= x0 || y1 <= y0) continue;
      const found = findInkRuns(ctx.getImageData(x0, y0, x1 - x0, y1 - y0));
      if (!found || !found.runs.length || !isRupeeShape(found.runs[0], found.ink)) continue;

      // Is the rupee already one of the characters read, or was it left out of the text?
      const tall = found.runs.filter((r) => r.y1 - r.y0 >= (y1 - y0) * 0.55).length;
      const chars = raw.replace(/[.,]/g, '').length;
      let fixed = '';
      if (tall === chars + 1) fixed = `₹${raw}`;
      else if (tall === chars || !/^\d/.test(raw)) fixed = `₹${raw.slice(1)}`;
      else continue;

      out += text.slice(cursor, at) + fixed;
      cursor = at + raw.length;
    }
    return out + text.slice(cursor);
  } catch {
    return text;
  }
}

const RECEIPT_DATE_LINE_RE =
  /\b\d{1,2}:\d{2}\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\b[\s.,'-]*\d|\d\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\b/i;

function stripReceiptDates(text) {
  const month = '(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*';
  return String(text || '')
    .replace(new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?[\\s./,'-]*${month}\\b[\\s./,'-]*(?:₹\\s*)?(?:\\d{4}|\\d{2}(?![\\d,.]))?`, 'gi'), ' ')
    .replace(new RegExp(`\\b${month}\\s+\\d{1,2}(?:st|nd|rd|th)?\\b[\\s,']*(?:₹\\s*)?(?:20\\d{2})?`, 'gi'), ' ')
    .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.](?:20)?\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?/gi, ' ');
}

function firstThreeWords(name) {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .join(' ')
    .replace(/\s+(?:via|at|on|from|using|for)$/i, '');
}

/* The payee is on, or just below, the "Paid to" line. */
function extractPayeeLine(rawText) {
  const lines = String(rawText || '').split(/\n+/);
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^\W{0,3}(?:paid\s+to|sent\s+to|payment\s+to|transferred\s+to|to\s*:)\s*(.*)$/i);
    if (!match) continue;
    for (const candidate of [match[1], lines[i + 1], lines[i + 2]]) {
      const cleaned = redactSensitiveReceiptText(candidate || '')
        .replace(/(?:(?:₹|\brs\.?|\binr)\s*[\d,]+(?:\.\d+)?|\s\S?\d[\d,]*(?:\.\d+)?)\s*$/i, '')
        .trim();
      if (/[A-Za-z]{2}/.test(cleaned)) return cleaned;
    }
  }
  return '';
}

/* UPI Lite versus bank account. Ignores "Try UPI Lite" style adverts. */
function mentionsUpiLite(rawText) {
  const withoutAds = String(rawText || '').replace(
    /\b(?:try|activate|enable|set\s*up|switch\s+to|introducing|pay\s+with|use)\b[^\n.]{0,20}?up[i1l|!]\s*l[i1l|!]te/gi,
    ' '
  );
  return /\bup[i1l|!]\s*[-•:]?\s*l[i1l|!]te\b/i.test(withoutAds);
}

/* The single OCR pipeline for BOTH Share Target and Import Receipt. */
async function runReceiptOcr(imageBlob, timeoutMs = LOCAL_OCR_TIMEOUT_MS) {
  let timerId = null;
  let worker = null;
  let bitmap = null;
  let settled = false;

  const terminateWorkerSafely = async (w) => {
    if (w && typeof w.terminate === 'function') {
      try { await w.terminate(); } catch { /* ignore */ }
    }
  };

  const timeoutPromise = new Promise((resolve) => {
    timerId = setTimeout(() => {
      settled = true;
      resolve({ text: '', status: 'timeout' });
    }, timeoutMs);
  });

  const runOcr = async () => {
    // Yield a frame so Shared Receipt Review modal paints smoothly before OCR starts
    await yieldUiFrame();
    if (settled) return { text: '', status: 'timeout' };

    // Fast native path if browser supports TextDetector
    if (typeof window.TextDetector === 'function' && typeof createImageBitmap === 'function') {
      try {
        const detector = new window.TextDetector();
        bitmap = await createImageBitmap(imageBlob);
        const blocks = await detector.detect(bitmap);
        if (Array.isArray(blocks) && blocks.length > 0) {
          const joined = blocks
            .map((b) => (b && typeof b.rawValue === 'string' ? b.rawValue : ''))
            .join(' ')
            .slice(0, MAX_SMS_INPUT_LEN);
          if (joined.trim()) return { text: joined, status: 'ok' };
        }
      } catch {
        /* fall through to Tesseract.js */
      } finally {
        if (bitmap && typeof bitmap.close === 'function') {
          try { bitmap.close(); } catch { /* ignore */ }
          bitmap = null;
        }
      }
    }

    // Client-side Tesseract.js WASM OCR (zero server/cloud uploads)
    const Tesseract = await loadTesseractClient();
    if (settled) return { text: '', status: 'timeout' };

    const prepped = await preprocessReceiptImageToCanvas(imageBlob);
    if (settled) return { text: '', status: 'timeout' };

    const createdWorker = await Tesseract.createWorker('eng');
    if (settled) {
      await terminateWorkerSafely(createdWorker);
      return { text: '', status: 'timeout' };
    }
    worker = createdWorker;

    let result;
    let source = prepped;
    try {
      result = await worker.recognize(prepped);
    } catch (err) {
      if (prepped === imageBlob || settled) throw err;
      source = imageBlob;
      result = await worker.recognize(imageBlob);
    }
    const rawText = restoreRupeeSigns(result && result.data, source).slice(0, MAX_SMS_INPUT_LEN);
    return { text: rawText, status: rawText.trim() ? 'ok' : 'empty' };
  };

  try {
    return await Promise.race([runOcr(), timeoutPromise]);
  } catch (err) {
    Diagnostics.recordError('ReceiptOCR', err);
    return { text: '', status: 'error', reason: describeOcrError(err) };
  } finally {
    settled = true;
    if (timerId !== null) clearTimeout(timerId);
    if (bitmap && typeof bitmap.close === 'function') {
      try { bitmap.close(); } catch { /* ignore */ }
    }
    await terminateWorkerSafely(worker);
    worker = null;
  }
}

/**
 * Privacy Redaction Pass (runs BEFORE parsing shared PhonePe/UPI text or OCR):
 * Strips account/card numbers & masked digits, UPI IDs/handles, phone numbers,
 * and UTR / reference / transaction IDs.
 */
function redactSensitiveReceiptText(rawText) {
  let s = String(rawText ?? '')
    .slice(0, MAX_SMS_INPUT_LEN)
    .replace(AppConfig.CONTROL_BIDI_RE, ' ');

  // 1. Strip UPI IDs / handles (e.g. merchant@ybl, name.123@okaxis, 9876543210@ibl)
  s = s.replace(/[A-Za-z0-9._%+-]{2,64}@[A-Za-z0-9.-]{2,32}/g, ' ');

  // 2. Strip UTR / Ref / Txn / Transaction / Order IDs with their tokens
  s = s.replace(
    /\b(?:utr|upi\s*ref(?:\s*no)?|ref(?:\.|\s*no|\s*id)?|txn(?:\s*id)?|transaction\s*id|order\s*id|rrn|reference(?:\s*no|\s*id)?)\s*[:#\-]?\s*[A-Za-z0-9\-]{4,40}\b/gi,
    ' '
  );

  // 3. Strip masked account/card patterns (A/c XX1234, Acct ****5678, XXXX 1234, Card ending 4321)
  s = s.replace(
    /\b(?:a\/c|acct|account|card)\s*(?:no\.?|number|ending|xx+|x+|\*+)?\s*[:#\-]?\s*[xX*]{2,12}[\d\s-]{2,8}\b/gi,
    ' '
  );
  s = s.replace(/\b(?:[xX*]{2,12}[\-\s]?\d{2,6}|\d{2,4}[xX*]{2,8}\d{2,4})\b/g, ' ');

  // 4. Strip Indian phone numbers (+91 / 91 / 0 prefixed or standalone 10-digit mobile numbers)
  s = s.replace(/(?:\+?91[\s-]?)?\b[6-9]\d{9}\b/g, ' ');

  // 5. Strip long 9-18 digit sequences (account, card, UTR, or numeric reference numbers)
  s = s.replace(/\b\d{9,18}\b/g, ' ');

  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Extracts ONLY the 4 allowlisted fields (name, price, time24, mode) from a shared payload.
 * Never retains raw text, image blobs, UTRs, UPI handles, phone numbers, or account numbers.
 */
function collectReceiptAmountCandidates(scrubbedText) {
  if (!scrubbedText) return [];
  // Remove dates, times (e.g. 20:25, 06:30 PM), and parenthesized badge noise like (2)
  const cleaned = String(scrubbedText)
    .replace(/\b\d{1,2}[:.]\d{2}(?::\d{2})?\s*(?:am|pm)?\b/gi, ' ')
    .replace(/\b(?:20\d{2}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})\b/g, ' ')
    .replace(/\b\d{1,2}[-\s](?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[-\s,]+\d{2,4}\b/gi, ' ')
    .replace(/\(\s*\d{1,2}\s*\)/g, ' ');

  const currencyCandidates = [];
  const currRe = /(?:₹|rs\.?|inr)\s*(\d{1,6}(?:,\d{2,3})*(?:\.\d{1,2})?)/gi;
  let cm;
  while ((cm = currRe.exec(cleaned)) !== null) {
    const rawNum = cm[1].replace(/,/g, '');
    const val = parseStrictAmount(rawNum);
    if (val !== null && val >= 1 && val <= 500000) {
      currencyCandidates.push(val);
    }
  }

  const standaloneCandidates = [];
  const re = /(?:^|[\s:₹])(\d{1,6}(?:,\d{2,3})*(?:\.\d{1,2})?)(?=[\s.,;:/-]|$)/g;
  let m;
  while ((m = re.exec(cleaned)) !== null) {
    const rawNum = m[1].replace(/,/g, '');
    if (/^20\d{2}$/.test(rawNum)) continue; // skip standalone year
    const val = parseStrictAmount(rawNum);
    if (val === null || val < 1 || val > 500000) continue;
    // Ignore isolated single-digit noise unless it has decimals (e.g. 5.00)
    if (rawNum.length === 1 && !rawNum.includes('.')) continue;
    standaloneCandidates.push(val);
  }

  return [...currencyCandidates, ...standaloneCandidates];
}

function resolveReceiptPriceWithRupeeMisreadGuard(primaryAmount, scrubbedText) {
  const all = [];
  if (primaryAmount !== null && primaryAmount !== undefined) {
    all.push(primaryAmount);
  }
  const extra = collectReceiptAmountCandidates(scrubbedText);
  for (const val of extra) {
    all.push(val);
  }
  if (all.length === 0) return null;

  // Duplicate-Amount '₹' -> '2' Check:
  // If two candidates exist where one equals '2' + theOther (e.g. 234 and 34), prefer the shorter value (34).
  const uniqueStrs = Array.from(new Set(all.map((v) => String(v))));
  for (const shorter of uniqueStrs) {
    if (uniqueStrs.includes(`2${shorter}`)) {
      const parsedShorter = parseStrictAmount(shorter);
      if (parsedShorter !== null) return parsedShorter;
    }
  }

  // Prefer repeated amount across Paid to / Debited from sections if primary was missing
  if (primaryAmount !== null && primaryAmount !== undefined) {
    return primaryAmount;
  }
  const counts = new Map();
  for (const v of all) {
    counts.set(v, (counts.get(v) || 0) + 1);
  }
  for (const [v, cnt] of counts.entries()) {
    if (cnt >= 2) return v;
  }
  return all[0];
}

function extractFallbackReceiptPrice(scrubbedText) {
  return resolveReceiptPriceWithRupeeMisreadGuard(null, scrubbedText);
}

function cleanOcrMerchantName(rawCandidate, extractedPrice) {
  if (!rawCandidate) return '';
  let s = String(rawCandidate)
    .replace(AppConfig.CONTROL_BIDI_RE, ' ')
    .replace(/[\r\n]+/g, ' ');

  // Strip leading OCR badge/icon artifacts like (2), [1], ✓, ✔, ®, ©, •, bullets, punctuation
  s = s.replace(/^(?:\s*(?:\(\s*\d{1,2}\s*\)|\[\s*\d{1,2}\s*\]|[✓✔✔•·®©™*#@|\-_+=<>~]+))+\s*/g, '');

  // Strip boilerplate receipt phrases & everything after Payment Details / Transaction Successful / Completed
  s = s.split(/\b(?:payment\s+details|transaction\s+successful|payment\s+successful|payment\s+completed|completed|successful|debited\s+from|powered\s+by|transfer\s+details|order\s+details|paid\s+using|utr|ref\s*no|transaction\s*id)\b/i)[0];
  s = s.replace(/\b(?:paid\s+to|sent\s+to|payment\s+to|transferred\s+to|to\s+vpa|upi\s+payment|upi)\b/gi, ' ');
  s = s.replace(/^\s*to\s+/i, '');

  // Strip extracted price (and any '2'+price misread twin) if it appears inside the merchant string
  if (extractedPrice !== null && extractedPrice !== undefined) {
    const pInt = String(Math.round(extractedPrice));
    const pExact = String(extractedPrice).replace('.', '\\.');
    const pMisread = `2${pInt}`;
    const priceRe = new RegExp(`(?:₹|rs\\.?|inr)?\\s*(?:${pExact}|${pInt}(?:\\.00)?|${pMisread}(?:\\.00)?)\\b`, 'gi');
    s = s.replace(priceRe, ' ');
  }

  // Strip residual dates/times, trailing single-letter OCR noise (e.g. "- P"), and punctuation
  s = s
    .replace(/\b\d{1,2}:\d{2}\s*(?:am|pm)?\b/gi, ' ')
    .replace(/\(\s*\d{1,2}\s*\)/g, ' ')
    .replace(/\s[-–—|]+\s*[A-Za-z0-9]?\s*$/g, ' ')
    .replace(/^[✓✔•·®©™:\-\s/|.,;]+|[✓✔•·®©™:\-\s/|.,;]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return sanitizeText(redactSensitiveReceiptText(s), 60);
}

function extractAllowlistedReceiptFields(rawCombinedText, hasUpiHint = false) {
  const rawCapped = String(rawCombinedText ?? '').slice(0, MAX_SMS_INPUT_LEN);
  const isPhonePeOrUpi =
    hasUpiHint ||
    /\b(phonepe|upi|gpay|google\s*pay|paytm|bhim|vpa)\b/i.test(rawCapped) ||
    /@[a-z]{2,15}\b/i.test(rawCapped);
  const isUpiLite = mentionsUpiLite(rawCapped);

  const scrubbed = redactSensitiveReceiptText(rawCapped);
  const parsed = parseIndianSmsOrUpi(scrubbed);

  const moneyText = stripReceiptDates(scrubbed);
  const price = resolveReceiptPriceWithRupeeMisreadGuard(
    parseIndianSmsOrUpi(moneyText).amount,
    moneyText
  );

  // Older PhonePe/GPay/Paytm receipt merchant fallback: Paid to / Sent to / Payment to / To
  let rawMerchantSource = parsed.merchant;
  if (!rawMerchantSource) {
    const oldReceiptMatch = scrubbed.match(
      /\b(?:paid\s+to|sent\s+to|payment\s+to|to)\s+([A-Za-z][A-Za-z0-9&'_.\-\s]{1,55})/i
    );
    rawMerchantSource = oldReceiptMatch && oldReceiptMatch[1] ? oldReceiptMatch[1] : '';
  }
  const name = firstThreeWords(
    cleanOcrMerchantName(extractPayeeLine(rawCapped) || rawMerchantSource, price)
  );

  const now24 = time12To24Hour(formatTime12Hour(new Date())) || '00:00';
  const time24 = parsed.time12 ? time12To24Hour(parsed.time12) || now24 : now24;
  const mode = isUpiLite
    ? 'UPI Lite'
    : isPhonePeOrUpi
      ? 'Bank Account'
      : VALID_MODES.has(parsed.mode)
        ? parsed.mode
        : 'Bank Account';

  return {
    name,
    price,
    time24,
    mode,
    hasTime: Boolean(parsed.time12),
    isCreditWarning: parsed.txType === 'credit'
  };
}

function closeSharedReceiptModal() {
  receiptSessionId++;
  receiptOcrInFlight = false;
  try {
    if (sharedReceiptPreviewWrap) sharedReceiptPreviewWrap.classList.add('hidden');
    if (sharedReceiptFileMeta) sharedReceiptFileMeta.textContent = '';
    setReceiptOcrStatus('');
    if (sharedReceiptFallbackSmsBtn) sharedReceiptFallbackSmsBtn.classList.add('hidden');
    if (sharedReceiptName) sharedReceiptName.value = '';
    if (sharedReceiptPrice) sharedReceiptPrice.value = '';
    if (sharedReceiptTime) sharedReceiptTime.value = '';
    if (sharedReceiptCategory) sharedReceiptCategory.value = CATEGORIES[0].value;
    if (sharedReceiptNote) sharedReceiptNote.value = '';
    setParseNotice(sharedReceiptNotice, '');
    closeModal(sharedReceiptModal);
  } finally {
    revokeReceiptObjectUrl();
    clearPendingSharePayload();
  }
}

function openSharedReceiptFallbackModal(message) {
  if (!sharedReceiptModal) return;
  receiptSessionId++;
  receiptOcrInFlight = false;
  revokeReceiptObjectUrl();
  setReceiptOcrStatus('');
  if (sharedReceiptPreviewWrap) sharedReceiptPreviewWrap.classList.add('hidden');
  if (sharedReceiptName) sharedReceiptName.value = '';
  if (sharedReceiptPrice) sharedReceiptPrice.value = '';
  if (sharedReceiptTime) {
    sharedReceiptTime.value = time12To24Hour(formatTime12Hour(new Date())) || '';
  }
  if (sharedReceiptMode) sharedReceiptMode.value = 'Bank Account';
  if (sharedReceiptCategory) sharedReceiptCategory.value = CATEGORIES[0].value;
  if (sharedReceiptNote) sharedReceiptNote.value = '';
  setParseNotice(
    sharedReceiptNotice,
    message || 'No active share payload found. Use Share Receipt from PhonePe, or enter Name, Price, Time & Mode below.',
    'is-warn'
  );
  openModalWithFocus(sharedReceiptModal, sharedReceiptName);
  const fallbackModalBody = sharedReceiptModal.querySelector('.modal-body');
  if (fallbackModalBody) fallbackModalBody.scrollTop = 0;
}

async function openSharedReceiptModalWithPayload(payload) {
  if (!sharedReceiptModal) return;
  if (!payload) {
    openSharedReceiptFallbackModal();
    return;
  }

  const sessionId = ++receiptSessionId;
  receiptOcrInFlight = false;
  revokeReceiptObjectUrl();
  setReceiptOcrStatus('');
  if (sharedReceiptFallbackSmsBtn) sharedReceiptFallbackSmsBtn.classList.add('hidden');

  let transientText = '';
  let ocrText = '';
  let hasImage = false;

  try {
    const sharedParts = [payload.title, payload.text, payload.url]
      .map((s) => String(s || '').trim())
      .filter(Boolean);
    transientText = sharedParts.join(' ').slice(0, MAX_SMS_INPUT_LEN);

    const rejectedReason = payload.fileRejectedReason || '';
    const validBlob = !rejectedReason ? reconstructReceiptBlob(payload) : null;

    if (rejectedReason === 'size') {
      setParseNotice(sharedReceiptNotice, 'Shared image exceeded the 10 MB limit and was skipped.', 'is-error');
    } else if (rejectedReason === 'type') {
      setParseNotice(sharedReceiptNotice, 'Unsupported file type skipped. Only PNG/JPG/WebP images are allowed.', 'is-error');
    } else if (validBlob) {
      hasImage = true;
      activeReceiptObjectUrl = URL.createObjectURL(validBlob);
      if (sharedReceiptPreviewImg) sharedReceiptPreviewImg.src = activeReceiptObjectUrl;
      if (sharedReceiptFileMeta) {
        const kb = Math.max(1, Math.round(validBlob.size / 1024));
        sharedReceiptFileMeta.textContent = `Temporary preview (${kb} KB) — discarded on close`;
      }
      if (sharedReceiptPreviewWrap) sharedReceiptPreviewWrap.classList.remove('hidden');
    } else if (sharedReceiptPreviewWrap) {
      sharedReceiptPreviewWrap.classList.add('hidden');
    }

    // Open review sheet immediately so user sees preview & live OCR status without cold-load delay
    const now24 = time12To24Hour(formatTime12Hour(new Date())) || '';
    if (sharedReceiptName) sharedReceiptName.value = '';
    if (sharedReceiptPrice) sharedReceiptPrice.value = '';
    if (sharedReceiptTime) sharedReceiptTime.value = now24;
    setParseNotice(sharedReceiptNotice, rejectedReason ? sharedReceiptNotice.textContent : '', rejectedReason ? 'is-error' : '');
    if (sharedReceiptMode) sharedReceiptMode.value = 'Bank Account';
    if (sharedReceiptCategory) sharedReceiptCategory.value = CATEGORIES[0].value;
    if (sharedReceiptNote) sharedReceiptNote.value = '';
    openModalWithFocus(sharedReceiptModal, sharedReceiptPrice);
    const receiptModalBody = sharedReceiptModal.querySelector('.modal-body');
    if (receiptModalBody) receiptModalBody.scrollTop = 0;

    // Anything the user edits while OCR runs must not be overwritten afterwards
    const formFields = [
      sharedReceiptName,
      sharedReceiptPrice,
      sharedReceiptTime,
      sharedReceiptMode,
      sharedReceiptCategory
    ];
    const initialValues = new Map(formFields.filter(Boolean).map((el) => [el, el.value]));
    const fillIfUntouched = (el, value) => {
      if (el && el.value === initialValues.get(el)) el.value = value;
    };

    // OCR runs whenever there is an image, even if the share also carried title/text/url
    let ocrFailure = '';
    if (validBlob) {
      receiptOcrInFlight = true;
      setReceiptOcrStatus('Reading receipt locally...', false);
      const outcome = await runReceiptOcr(validBlob);
      if (sessionId !== receiptSessionId) return; // closed or replaced while reading
      receiptOcrInFlight = false;
      if (outcome.status === 'ok' && outcome.text) {
        ocrText = outcome.text;
      } else {
        ocrFailure =
          outcome.status === 'timeout'
            ? 'timed out'
            : outcome.status === 'empty'
              ? 'no text found'
              : outcome.reason || 'unknown error';
      }
    }

    // Image text wins; shared text only fills gaps, and only if it holds an amount
    const textFields = extractAllowlistedReceiptFields(transientText, hasImage);
    let fields = textFields;
    if (ocrText) {
      const imageFields = extractAllowlistedReceiptFields(ocrText, true);
      const useText = textFields.price !== null;
      fields = {
        ...imageFields,
        mode: textFields.mode === 'UPI Lite' ? 'UPI Lite' : imageFields.mode,
        name: imageFields.name || (useText ? textFields.name : ''),
        price: imageFields.price !== null ? imageFields.price : textFields.price,
        time24: !imageFields.hasTime && textFields.hasTime ? textFields.time24 : imageFields.time24
      };
    } else if (hasImage && textFields.price === null) {
      fields = { ...textFields, name: '', isCreditWarning: false };
    }

    if (ocrFailure) {
      setReceiptOcrStatus(`Local OCR failed: ${ocrFailure}`, true);
    } else if (ocrText) {
      const found = Boolean(fields.name) || fields.price !== null;
      setReceiptOcrStatus(
        found ? 'Fields detected — sensitive IDs scrubbed.' : 'Local OCR failed: no receipt fields found',
        !found
      );
    }
    if (sharedReceiptFallbackSmsBtn) {
      const needsHelp = hasImage && (Boolean(ocrFailure) || fields.price === null);
      sharedReceiptFallbackSmsBtn.classList.toggle('hidden', !needsHelp);
    }

    fillIfUntouched(sharedReceiptName, fields.name);
    fillIfUntouched(sharedReceiptPrice, fields.price !== null ? String(fields.price) : '');
    fillIfUntouched(sharedReceiptTime, fields.time24);
    fillIfUntouched(sharedReceiptMode, fields.mode);
    const inferredCat = inferCategoryFromMerchant(fields.name);
    fillIfUntouched(
      sharedReceiptCategory,
      VALID_CATEGORIES.has(inferredCat) ? inferredCat : CATEGORIES[0].value
    );
    if (receiptModalBody) receiptModalBody.scrollTop = 0;

    if (!rejectedReason) {
      if (fields.isCreditWarning) {
        setParseNotice(
          sharedReceiptNotice,
          'Warning: Shared receipt looks like a credit or refund. Confirm before adding.',
          'is-warn'
        );
      } else if (fields.price !== null) {
        setParseNotice(
          sharedReceiptNotice,
          `Sensitive IDs scrubbed. Extracted ${formatINR(fields.price)} — tap Add Expense to save.`,
          'is-ok'
        );
      } else if (hasImage) {
        setParseNotice(
          sharedReceiptNotice,
          'Receipt preview attached (not saved). Confirm Name, Price, Time & Mode below.',
          'is-warn'
        );
      } else {
        setParseNotice(
          sharedReceiptNotice,
          'Sensitive IDs scrubbed. Review Name, Price, Time & Mode before saving.',
          'is-warn'
        );
      }
    }
  } catch (err) {
    Diagnostics.recordError('SharedReceiptOpen', err);
    if (sessionId !== receiptSessionId) return;
    receiptOcrInFlight = false;
    setReceiptOcrStatus(`Local OCR failed: ${describeOcrError(err)}`, true);
    setParseNotice(sharedReceiptNotice, 'Could not read shared receipt. Enter Name, Price, Time & Mode below.', 'is-warn');
  } finally {
    // Always drop raw text and blob references immediately after extraction
    transientText = '';
    ocrText = '';
    if (payload && typeof payload === 'object') {
      payload.fileBuffer = null;
      payload.fileBlob = null;
      payload.text = '';
      payload.title = '';
      payload.url = '';
    }
    await clearPendingSharePayload();
  }
}

async function checkAndHandleSharedTarget(forceCheckDb = false) {
  const hasQuery = hasPendingSharedParam();
  if (!hasQuery && !forceCheckDb) return;
  try {
    if (hasQuery) clearSharedQueryParam();
    const payload = await consumePendingSharePayload();
    const hasBlobOrBuffer = Boolean(
      payload &&
        (payload.fileBuffer instanceof ArrayBuffer && payload.fileBuffer.byteLength > 0 ||
         payload.fileBlob && Number(payload.fileBlob.size) > 0 ||
         payload.fileRejectedReason)
    );
    const hasText = Boolean(
      payload &&
        [payload.title, payload.text, payload.url].some((s) => String(s || '').trim().length > 0)
    );

    if (!payload || (!hasBlobOrBuffer && !hasText)) {
      if (hasQuery) {
        openSharedReceiptFallbackModal(
          'Opened outside a Share Receipt session. Share from PhonePe or enter the 4 fields below.'
        );
      }
      return;
    }
    await openSharedReceiptModalWithPayload(payload);
  } catch (err) {
    Diagnostics.recordError('ShareTargetIntake', err);
    revokeReceiptObjectUrl();
    await clearPendingSharePayload();
    applyTabUI('home', true);
    if (hasQuery) {
      showAppToast('Could not open shared receipt. Returned to Home.');
    }
  }
}

bindSingleTapAction(closeSharedReceiptBtn, 'receipt:close', closeSharedReceiptModal);
bindSingleTapAction(cancelSharedReceiptBtn, 'receipt:cancel', closeSharedReceiptModal);
function triggerGalleryReceiptPicker() {
  if (!receiptFileInput) return;
  receiptFileInput.value = '';
  receiptFileInput.click();
}

onEl(openImportReceiptBtn, 'click', triggerGalleryReceiptPicker);
onEl(sharedReceiptImportBtn, 'click', triggerGalleryReceiptPicker);

onEl(receiptFileInput, 'change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const mime = typeof file.type === 'string' ? file.type.trim().toLowerCase() : '';
  if (!mime.startsWith('image/') || mime.includes('svg')) {
    showAppToast('Only PNG, JPG, or WebP receipt images are allowed.');
    receiptFileInput.value = '';
    return;
  }
  if (file.size <= 0 || file.size > MAX_RECEIPT_BYTES) {
    showAppToast('Receipt image must be under 10 MB.');
    receiptFileInput.value = '';
    return;
  }
  try {
    const buf = await file.arrayBuffer();
    await openSharedReceiptModalWithPayload({
      title: '',
      text: '',
      url: '',
      fileBuffer: buf,
      fileBlob: null,
      fileName: file.name || 'receipt.jpg',
      fileType: mime,
      fileSize: buf.byteLength || file.size,
      fileRejectedReason: '',
      receivedAt: Date.now()
    });
  } catch (err) {
    Diagnostics.recordError('GalleryImport', err);
    showAppToast('Could not open selected image.');
  } finally {
    receiptFileInput.value = '';
  }
});

bindSingleTapAction(sharedReceiptFallbackSmsBtn, 'receipt:fallbackSms', () => {
  closeSharedReceiptModal();
  openSmsParserModal();
});

onEl(sharedReceiptQuickAmounts, 'click', (e) => {
  const btn = e.target.closest('[data-receipt-amt]');
  if (!btn || !sharedReceiptPrice) return;
  const val = parseStrictAmount(btn.dataset.receiptAmt);
  if (val === null) return;
  sharedReceiptPrice.value = String(val);
  sharedReceiptPrice.focus();
});

onEl(sharedReceiptForm, 'submit', (e) => {
  e.preventDefault();
  if (saveSharedReceiptBtn) saveSharedReceiptBtn.click();
});

bindSingleTapAction(saveSharedReceiptBtn, 'receipt:save', async () => {
  let saved = false;
  try {
    const cleanName = sanitizeText(
      redactSensitiveReceiptText(sharedReceiptName ? sharedReceiptName.value : ''),
      60
    );
    const rawTime24 = sharedReceiptTime ? sharedReceiptTime.value.trim() : '';
    const time12 = rawTime24 ? time24To12Hour(rawTime24) : formatTime12Hour(new Date());
    const mode =
      sharedReceiptMode && VALID_MODES.has(sharedReceiptMode.value)
        ? sharedReceiptMode.value
        : 'Bank Account';
    const selectedCategory =
      sharedReceiptCategory && VALID_CATEGORIES.has(sharedReceiptCategory.value)
        ? sharedReceiptCategory.value
        : inferCategoryFromMerchant(cleanName);
    const cleanUserNote = sanitizeText(sharedReceiptNote ? sharedReceiptNote.value : '', 60);
    const combinedNote = sanitizeText(
      cleanName && cleanUserNote
        ? `${cleanName} — ${cleanUserNote}`
        : cleanUserNote || cleanName,
      60
    );

    saved = await commitParsedExpenseEntry({
      amount: sharedReceiptPrice ? sharedReceiptPrice.value : '',
      category: VALID_CATEGORIES.has(selectedCategory) ? selectedCategory : 'Other',
      mode,
      date: getTodayISO(),
      note: combinedNote,
      time12
    });
  } catch (err) {
    Diagnostics.recordError('SharedReceiptSave', err);
    showAppToast('Could not save shared receipt. Please try again.');
  } finally {
    if (saved) {
      closeSharedReceiptModal();
    } else {
      await clearPendingSharePayload();
    }
  }
});

/* ============================================================================
   23. BOOTSTRAPPING (ALWAYS OPENS ON HOME AT SCROLL 0,0)
   ============================================================================ */
function init() {
  try {
  populateCategorySelects();
  SoundService.preload();
  StorageService.cleanupExpiredPreRestoreSnapshot();
  AppSelfTest.run();
  registerOfflineServiceWorker();

  const savedTheme = safeGetItem(StorageService.THEME_KEY, 'light');
  applyTheme(savedTheme, false);
  updateSoundToggleUI();

  if (activeMonthInput) activeMonthInput.value = activeMonth;
  if (dateInput) dateInput.value = getTodayISO();

  previousMonthStatusByYm[activeMonth] = getMonthHealthStatus(
    AnalyticsEngine.calculateMonthMetrics(activeMonth)
  );

  updateDiagnosticsReadout();

  // Capture Share Target query flag BEFORE history.replaceState strips query parameters
  const launchedFromShareTarget = hasPendingSharedParam();

  // Clear any legacy saved tab so cold startup always begins on Home at (0, 0)
  safeRemoveItem(TAB_KEY);
  applyTabUI('home', true);
  if (!launchedFromShareTarget && window.history && window.history.replaceState) {
    window.history.replaceState({ tyrView: 'home', tyrModal: null }, '', window.location.pathname);
  }

  if (!launchedFromShareTarget) {
    if (safeGetItem(StorageService.WELCOME_SEEN_KEY) !== 'true') {
      openModalWithFocus(welcomeModal, closeWelcomeBtn);
    } else {
      checkMonthlyBudgetPrompt();
    }
  }

  if (StorageService.isDriveOptedIn()) {
    updateSyncUI('Saved Locally (Sync Drive)', 'default');
  } else {
    updateSyncUI('Saved on Device', 'default');
  }

  renderAppMetadata();
  syncSearchClearBtn();
  renderMoreList();
  renderAll();
  checkAndHandleSharedTarget(true);
  } catch (err) {
    Diagnostics.recordError('Init', err);
    applyTabUI('home', true);
    showAppToast('Recovered to Home screen after startup issue');
  }
}

init();
