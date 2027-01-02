# TrackYourRupee — Personal Daily Ledger (Offline-First PWA)

A fast, privacy-focused personal expense tracker built with Vanilla HTML, CSS, and JavaScript. Designed for one-handed mobile tracking across Indian payment modes (**Cash**, **UPI Lite**, and **UPI Bank**) with zero backend servers and optional single-file Google Drive backup.

**Live App:** https://trackyourrupee.vercel.app

---

## Key Features

- **One-Handed Mobile-First Ledger:** Warm-paper light mode and matte charcoal dark mode, clean single-row mobile header, 1-tap category chips, bottom-sheet modals, and 44px touch targets.
- **Quick Rupee Bumps & Live Safe-Spend Preview:** Focusing the Amount field reveals a slim contextual bar with `+10`, `+20`, `+50`, `+100`, and `Clear`, plus a live preview of how much of today's safe spend (or the selected category cap) remains after the entry—collapsing cleanly to 0px when unfocused.
- **Offline-First Storage & Hardened PWA:** Stores budgets, caps, shortcuts, recurring bills, and expenses in backward-compatible `localStorage` (`v4` schema) with a cache-first (background-refresh) core Service Worker and Range/206-safe media caching.
- **Smart Monthly Budgets & Rollover:** Add mid-month funds, replace base limits, schedule reminders, and automatically carry forward unspent balances or deficits across months.
- **Automatic Timestamps & In-Place Editing:** Zero-tap local timestamp capture on logged expenses (including shortcuts and fixed bills), reverse-chronological same-day sorting, optional time editing inside the History modal, and `Time` column support in CSV/JSON/Drive backups.
- **Category Caps, Insights & Full Backups:** Per-category spending caps, Month-over-Month comparisons, in-place transaction editing, 1-tap shortcuts, recurring monthly bills, full `.json` snapshot backup/restore with rollback protection, and UTF-8 BOM formula-safe `.csv` export.
- **Optional Google Drive Sync (`drive.file`):** Uses Google Identity Services (OAuth 2.0) to sync a single private `expense.json` file with serialized read-merge-write conflict protection.

---

## Security & Privacy Highlights

- **Zero-Backend Privacy:** Financial records remain strictly on your device and optionally inside your own Google Drive `expense.json` file.
- **Strict Headers & CSP:** `vercel.json` enforces HSTS, `X-Frame-Options: DENY`, `nosniff`, `Permissions-Policy`, and a strict Content Security Policy with `form-action 'self'` and `frame-ancestors 'none'`.
- **Hardened Input & DOM Handling:** Safe DOM rendering (`textContent`), integer-paise math, strict numeric/date validation, control/bidi character stripping, import volume caps, and CSV formula-injection guards.

---

## Asset Folder Structure

Copy your existing `icons/` and `sounds/` folders straight alongside the root files—all paths remain unchanged:

- `./icons/icon-192.png`, `./icons/icon-512.png`, `./icons/icon-maskable-512.png`
- `./sounds/added.mp3`, `./sounds/deducted.mp3`, `./sounds/orange.mp3`, `./sounds/red.mp3`

---

## Author

Developed by **Muhammed Nihal Aalum**  
GitHub: [@mdnihalaalum](https://github.com/mdnihalaalum)
