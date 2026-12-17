# VectorForge Browser

A basic image-to-SVG converter that runs entirely in the browser. Convert an image, remove its background, change colours and text, and download the result — no account, no server, and files never leave the device.

- **Specification:** [`AGENTS.md`](./AGENTS.md) — the authoritative product spec, architecture and coding rules. Read it before making changes.
- **Claude Code notes:** [`CLAUDE.md`](./CLAUDE.md) — imports `AGENTS.md` plus working agreements.
- **Guide (PDF):** [`docs/VectorForge-Browser-Guide.pdf`](./docs/VectorForge-Browser-Guide.pdf) — how the app works, a screenshot walkthrough, and the technical decisions with their reasons. Regenerate with `npm run docs:guide` (screenshots in `docs/guide/screenshots/`).
- **This file:** requirements, how to run the project, and **where work was left off**. Keep the [Status](#status) and [Session log](#session-log) sections up to date at the end of every working session.

---

## Status

> **Start here in a new session.** This section says what exists, what is next, and what is blocked.

| Phase | Name | Status |
| ----- | ---- | ------ |
| 0 | Foundation | Done |
| 1 | Upload and storage | Done |
| 2 | Conversion | Done |
| 3 | Background removal | Done |
| 4 | Basic editing (colours, text) | Done |
| 5 | Download and history | Done |
| 6 | Polish and release | In progress |
| 7 | Guided tour | In progress (WebKit run pending) |

Phase details and exit criteria: `AGENTS.md` §12. Status values: *Not started*, *In progress*, *Done*, *Blocked*.

**Current state:** Phases 0–5 done; Phase 6 done except deployment. Accessibility pass (axe-core on every screen, contrast fixed), inline hints for every setting, keyboard shortcuts list, browser matrix: Chromium 45/45 and Firefox 45/45 on Windows, WebKit 45/46 (1 skipped by design: the pre-Phase-6 Blob-format test, which WebKit's private contexts cannot set up) in Playwright's Linux image (`npm run test:e2e:linux -- --project=webkit`). CI workflow for all three engines in `.github/workflows/ci.yml` (runs once pushed). Git on `develop`; Phases 0–5 committed, Phase 6 staged. Remote `origin` on GitHub.

**Phase 7:** guided tour built (`src/features/tour/`). Chromium 56/56 and Firefox 56/56 on Windows; WebKit not yet run for Phase 7 (Docker was not running).

**Next step:** Run the WebKit suite (`npm run test:e2e:linux -- --project=webkit`, needs Docker) to close Phase 7. Deploy the static build (`out/`) to the chosen host with the headers in `serve.json` — the last Phase 6 exit criterion. Waiting on the hosting decision (open decision 1).

**Decisions made:**

- Git: local repository, `develop` for work, `master` for reviewed phases. No remote yet.
- Unit tests: **none** — no Vitest, no unit test files (owner decision, 2026-12-15; recorded in `AGENTS.md` §11). Verification is typecheck, lint, Playwright E2E and the static build.
- TypeScript stays on 5.9 (TypeScript 7 is available but Next.js support is unverified).

**Open decisions:**

1. Hosting for the static build (any static host works; it should send the headers in `serve.json`).

**VTracer verification (2026-12-16) — `@visioncortex/vtracer` 1.0.0 passes, with one integration caveat:**

| Check | Result |
| ----- | ------ |
| Licence | MIT OR Apache-2.0 |
| Age | Published 2026-11-30 (16 days; rule needs 14) |
| Size | `vtracer_wasm_bg.wasm` 688 KB, ~285 KB gzipped; loaded lazily |
| API | `vectorize_rgba(rgba, width, height, options)` takes raw RGBA, so our own preprocessing feeds it directly. Options include presets (`bw`, `poster`, `photo`), `maxColors`, `filterSpeckle`, `binaryThreshold`, `pathPrecision`, `cornerThreshold`, `lengthThreshold`, `spliceThreshold`, `layerDifference` |
| Browsers | Works in a module Web Worker under our CSP (`'wasm-unsafe-eval'`, `connect-src 'self'`) on Chromium 159, Firefox 159 and WebKit 27.2, with no console errors |
| Output | Only `<path>` elements: no `<image>`, base64 or scripts. Has `width`/`height` but **no `viewBox`**, which Phase 2 adds after tracing |
| Cancel | `worker.terminate()` stops a running trace at once on all three engines, and no further messages arrive |
| Errors | Invalid input throws a catchable JS `Error`; the module keeps working afterwards |
| Main thread | Stays responsive during long traces (worst timer lag 47 ms on WebKit) |

- **Caveat:** the npm package is a Node build (`wasm-pack --target nodejs`). Its loader reads the `.wasm` with `fs.readFileSync`, so it cannot be bundled for the browser as-is. The `.wasm` itself only imports standard wasm-bindgen helpers (no `fs`, no threads). Plan: pin the package as a dependency for provenance and licence, copy `vtracer_wasm_bg.wasm` into `public/wasm/`, and keep a small browser loader derived from its glue code (the same functions, loaded with `WebAssembly.instantiateStreaming`). A sync script regenerates both and fails if the glue changes shape. No Rust toolchain is needed.
- **Phase 2 findings (2026-12-16):**
  - Real photos (Windows stock wallpapers) at 8–9 MP took 30–145 s to trace; at 1 MP 2–5 s, at 0.5 MP about 2 s. Budgets were set per mode from these numbers (see `TRACE_LIMITS`).
  - **WebKit on Windows (Playwright 27.2) has no `OffscreenCanvas` in workers**, so uploads fail there with "This browser cannot process images in the background…". Real Safari has it since 16.4. Phase 6 must run the WebKit suite on macOS or Linux (for example in CI) to verify Safari.
  - Firefox showed two real bugs, both fixed: `navigator.storage.persist()` waits for a permission prompt (no longer awaited), and Firefox decodes PNGs with corrupt image data as blank pixels (PNG data is now inflated with `DecompressionStream` to reject it consistently).
  - Zod 4 probes `new Function`; Firefox logs the CSP block as an error. Fixed with `jitless` (`src/lib/validation.ts`).
  - `npm audit`: 3 moderate advisories in `css-what` (via SVGO's `css-select`) about selector parsing. The only offered fix downgrades SVGO to 3.0.3. Exposure is low: our sanitiser removes `<style>` before any CSS-selector plugin runs, and traced output has no CSS. Re-check when SVGO updates.
- **Earlier risk note:** the `photo` preset on noisy synthetic pixels is slow: about 22 s for 1 MP and about 145 s for 4 MP on all three engines, and `maxColors` did not help on noise. Measure real photos after our own quantisation; `TRACE_LIMITS.photoMaxPixels` (2 MP) may need lowering to stay under the 120 s timeout.

---

## Using VectorForge Browser

1. **Upload** an image (PNG, JPEG, WebP, BMP) or an SVG file: drop it on the page or choose it.
2. **Convert** (images only): pick a mode — Colour for logos and illustrations, Black & white for line art, Photo for photographs — adjust the settings if needed, optionally switch on **Remove background** (works on plain backgrounds), then **Convert to SVG**.
3. **Edit** the SVG: pick a colour in the palette and choose a new one to change every shape in that colour; click a shape to change only its fill; set a background colour; for SVG files with text, change the wording, colour, size and font. Undo and redo with the buttons or Ctrl/⌘+Z and Ctrl/⌘+Shift+Z; Esc deselects.
4. **Download** the SVG, or a PNG at 1×, 2× or 4×.
5. **Recent** lists what you worked on (kept only in this browser): open an item again with its edits, download its SVG, delete it, or clear everything.

A short **tour** shows these steps on your first visit. Skip it or press Esc to close it; it does not come back. Replay it any time with **Tour** in the header.

Nothing is uploaded anywhere: all processing happens in your browser.

---

## Requirements

### Product requirements (summary of `AGENTS.md` §4)

- **Upload** PNG, JPEG, WebP or BMP (up to 25 MB, 10,000 × 10,000 px); open SVG files for editing.
- **Convert** in three modes — Colour, Black & white, Photo — with basic settings (colours or threshold, detail, smoothness).
- **Remove background** by flood-filling from the image edges with a tolerance slider and a preview.
- **Change colours:** palette recolour (all shapes of one colour), single-shape fill, document background.
- **Change text** in SVGs that contain text: content, colour, size, font.
- **Undo / redo** for every edit.
- **Download** SVG or PNG (1×, 2×, 4×).
- **Recent conversions** stored in the browser (default 20), with reopen, delete, clear all and storage usage.

### Technical constraints

- **No backend:** no API routes, Route Handlers, Server Actions, database or server storage.
- **No queue service:** no BullMQ, Redis or job server. Conversions run one at a time in a Web Worker.
- **No authentication:** use-and-go.
- **Browser storage only:** IndexedDB (records and image blobs), localStorage (preferences), sessionStorage (per-tab UI), always through `src/storage/`.
- **No runtime network calls** except the app's own static files.
- Next.js static export, TypeScript strict, Tailwind CSS only, Zustand for shared state (with required store comments), Zod for validating stored data.

### Development requirements

- Node.js 24 (same as the main VectorForge repo)
- npm
- A modern browser for development (Chromium, Firefox or Safari)
- Playwright browsers for E2E tests: `npx playwright install`

No Docker, database, Redis or environment secrets are needed.

### Browser support

Latest two versions of Chrome, Edge, Firefox and Safari, desktop and mobile. Required APIs: Web Workers, WebAssembly, IndexedDB, `OffscreenCanvas`, `createImageBitmap`, `navigator.storage`. When storage is unavailable (for example some private-browsing modes), the app must still convert and download.

---

## Getting started

```bash
npm install
npx playwright install chromium firefox   # once, for E2E tests
npm run dev                       # development server on http://localhost:3000
npm run build                     # static export into out/
npm run serve                     # serve out/ on http://localhost:4173 with the reference headers
```

### Scripts

| Command | Purpose |
| ------- | ------- |
| `npm run dev` | Development server |
| `npm run build` | Static export to `out/` |
| `npm run serve` | Serve `out/` with a plain static server and the headers in `serve.json` |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm run test:e2e` | Builds, serves `out/` and runs the Playwright tests (Chromium, Firefox, WebKit; add `--project=chromium` for one) |
| `npm run docs:guide` | Builds the app, captures walkthrough screenshots and renders `docs/VectorForge-Browser-Guide.pdf` |
| `npm run test:e2e:linux` | Runs the tests in Playwright's Linux Docker image — needed for WebKit, whose Windows build lacks `OffscreenCanvas` in workers. Example: `npm run test:e2e:linux -- --project=webkit` |

### Security headers

A static export cannot send headers itself. The CSP is embedded as a `<meta>` tag in production builds, and the static host should also send the headers listed in `serve.json` (adds `frame-ancestors`, `X-Frame-Options`, `nosniff` and others). The policy and the reasons for each exception are in `src/lib/config/security.ts`; keep that file and `serve.json` in sync.

### Deploying

`npm run build` writes a complete static site to `out/`. Upload that folder to any static host (for example GitHub Pages, Netlify, Cloudflare Pages, S3 + CloudFront, or nginx) and:

- serve `.wasm` files as `application/wasm`;
- send the headers in `serve.json` (Content-Security-Policy, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`); the CSP is also embedded as a `<meta>` tag, but `frame-ancestors` only works as a header;
- serve `/history` from `history.html` (clean URLs) and unknown paths with `404.html`.

No server code, environment variables or secrets are involved.

---

## Phase 0 checklist

- [x] Resolve open decisions 1 and 4 (git, unit tests).
- [x] Scaffold Next.js (stable) with TypeScript, ESLint, Tailwind, App Router, `src/` directory.
- [x] `next.config.ts`: `output: "export"`; no API routes or Server Actions anywhere.
- [x] `src/app/globals.css` with the theme tokens from `AGENTS.md` §3.
- [x] Folder structure from `AGENTS.md` §8 (empty folders get a short README or are created when first used).
- [x] First Zustand store (`usePreferencesStore`, persisted to localStorage) as the reference for §9 conventions and comments.
- [x] Central limits in `src/lib/config/limits.ts`.
- [x] Playwright configured with smoke tests (Vitest dropped: no unit tests).
- [x] Document the CSP and security headers for the static host (`AGENTS.md` §10).
- [x] Verify: `npm run build` produces `out/`, which works from a plain static server with no Node runtime.
- [x] Update [Status](#status) and the [Session log](#session-log).

---

## Phase 1 checklist

- [x] Drop zone and file picker; one image at a time.
- [x] Format detection from signature bytes (`src/lib/processing/file-signature.ts`); name and MIME type ignored.
- [x] Size and dimension limits checked from the header before decoding (`image-header.ts`).
- [x] Decode and re-encode in a Web Worker (`src/workers/import.worker.ts`); metadata and appended data dropped. JPEG stays JPEG (q 0.92), other formats become PNG. BMP uses the browser's decoder (no custom decoder needed so far; recheck on WebKit in Phase 6).
- [x] Clear errors: unsupported, SVG not yet available, empty, over 25 MB, over 10,000 px, corrupt, too large for the browser, timeout.
- [x] IndexedDB wrapper with versioned migrations (`src/storage/db.ts`), Zod schemas, `conversions` + `blobs` stores, record and blob written in one transaction.
- [x] Invalid records skipped and reported; recent-items limit deletes oldest records with their blobs.
- [x] Blocked storage and `QuotaExceededError` handled; the app keeps working and says what was not saved.
- [x] Storage estimate shown; persistent storage requested after the first saved item.
- [x] Stores: `useConverterStore`, `useHistoryStore` (§9 comments).
- [x] E2E: upload formats and rejections, re-encoding, reload, limit, invalid records, blocked storage, full quota.

---

## Phase 2 checklist

- [x] VTracer 1.0.0 pinned; `npm run vtracer:sync` copies the `.wasm` and generates the browser loader (`src/lib/processing/vtracer/`). The `.wasm` is bundled as a hashed asset and loaded lazily in the worker.
- [x] Convert worker (`src/workers/convert.worker.ts`) with the typed messages from `AGENTS.md` §6; client with Cancel and 120 s timeout (`worker.terminate()`, fresh worker next time).
- [x] Preprocessing: decode, downscale to the per-mode tracing budget (measured: Colour 2 MP, Photo 1 MP, Black & white 4 MP, 1 MP on low-memory devices). Colour reduction and threshold use VTracer's own `maxColors` / `binaryThreshold` instead of separate TypeScript passes.
- [x] Three modes with presets; Colours / Threshold, Detail, Smoothness (`src/lib/config/presets.ts`).
- [x] Sanitise (allowlist SVGO plugin, ported) → SVGO `preset-default` → `viewBox` + original size, in one pass in the worker. `mergePaths`, `moveElemsAttrsToGroup` and default-fill removal are off so every shape keeps its own explicit fill for Phase 4.
- [x] DOMPurify second pass on the main thread; the result renders as an `<img>` from a blob URL (inline rendering comes with the editor in Phase 4).
- [x] Honest status: Preparing → Tracing → Optimizing → Done, with elapsed seconds; no percentages.
- [x] Records store settings, status (`converting`, `done`, `failed`, `cancelled`; stale `converting` reads as `interrupted`) and the result SVG blob.
- [x] Upload and settings are locked while a conversion runs.
- [x] E2E: every mode produces vector-only SVG with `viewBox`; black & white has only black shapes; cancel stops within 2 s and a fresh worker converts next; main thread frames stay under 200 ms while tracing; timeout (fake clock); result survives reload.

---

## Phase 3 checklist

- [x] Remove background toggle and Tolerance slider (0–100 %, default 15 %), with an honest hint: it removes the border colour, it does not detect the subject.
- [x] Removal (`src/lib/processing/background.ts`): dominant border colour (coarse groups, then the most common exact colour), 4-connected flood fill from the border through pixels within tolerance and through already-transparent pixels. Enclosed areas in the background colour are kept.
- [x] Runs in the convert worker on the prepared (downscaled) pixels, before tracing.
- [x] Preview: `previewBackground` worker message, same preparation as the conversion, drawn on a canvas over a checkerboard in the Original card; shows the background colour found and the share removed. Debounced 200 ms; outdated answers are dropped.
- [x] Transparency kept: alpha hardened to 0/255; colour modes pad 1 px of transparency so VTracer always discards transparent pixels (it traced a transparent hole as black otherwise); black & white paints transparent pixels white.
- [x] Settings stored with each record (`removeBackground`, `backgroundTolerance`; older records default to off).
- [x] Fixed: the Colours and Threshold sliders had no accessible name (a wrapping `<label>` bound to the `<output>`); one `Slider` component now labels them with `htmlFor`.
- [x] E2E: plain background traced without background shapes (transparent corners); tolerance controls how much of a noisy background is removed; preview and result agree on transparency for > 98 % of pixels; transparent images keep transparency and holes in Colour, Photo and Black & white.


---

## Phase 4 checklist

- [x] SVG import: signature-detected SVG files are sanitised in the import worker (entities rejected, allowlist plugin, root size normalised to px + `viewBox`, 10 MB cap) and stored sanitised; no conversion settings for them.
- [x] Editor model, parser (from DOMPurify output) and serialiser (`src/features/editor/document/`); model additions recorded in `AGENTS.md` §7.
- [x] Commands as plain data with pure apply/revert: recolour, change fill, change text, change text style, set background; merged picker drags are one undo step; undo history capped at 200 steps.
- [x] Canvas: inline React rendering of the model (memoised per element, so edits re-render only what changed), click to select, selection outline.
- [x] Panels: palette, selected shape fill, background (transparent or colour), text list (content, colour, size, web-safe font), undo/redo buttons with shortcuts, save status. Traced results say they contain no editable text.
- [x] Edits saved as `record.edited` (own blob) 300 ms after each change; a new conversion drops them, with a note before converting again.
- [x] Measured: a 10,000-shape SVG opens in about 1.3 s; dragging a palette colour across it takes 35–45 ms per frame.
- [x] E2E: palette recolour with exact undo/redo (buttons and keys) and merged drags; single-shape fill, Esc, background colour; text content/colour/size/font with exact undo/redo, saved with loose text kept; hostile SVG sanitised with no outside requests; SVG rejections (entities, no size, malformed).


---

## Phase 5 checklist

- [x] Download panel: SVG serialised from the editor model; PNG drawn through canvas at 1×, 2× or 4× (preference in localStorage), longest edge capped at 4096 px with the capped size shown; file names from the upload (`logo.svg`, `logo@2x.png`).
- [x] `/history` page with a shared header and navigation: thumbnails (edits → result → original), status, mode, size; Open, SVG download, Delete; Clear all with an inline confirmation; keep-limit select (3–50) applied immediately; storage usage line.
- [x] Reopen restores image, settings, result and saved edits; further edits save into the same record. Undo history is not restored (not stored).
- [x] Storage: `loadConversion`, `deleteConversion`, `clearConversions` (clears both stores, orphans included), `trimConversions`.
- [x] Fixed: Next.js 16 static export prefetch files 404 on a plain static host (path mismatch); internal links no longer prefetch.
- [x] E2E: SVG and PNG downloads match the edited canvas pixel for pixel (< 1 % differing pixels), PNG size and cap, file names; reopen with result and edits (raster and SVG file); download from the list; delete; clear all leaves no record or blob; lowering the limit deletes the oldest now.


---

## Phase 6 checklist

- [x] Accessibility pass: axe-core (WCAG 2.1 A/AA) on the empty converter, a converted result with editor and downloads, an SVG with text, and the recent page — no violations. Fixed: small text used the tertiary colour (3.2:1); now 5.7:1.
- [x] Inline help: hints for every setting (Detail and Smoothness added); keyboard shortcuts list in the Edit panel.
- [x] Responsive layout checked at 1280 px and 390 px on every screen: no horizontal scroll.
- [x] Fixed: "Edits saved" could show while a newer edit was still waiting to be saved; any edit now shows "Saving edits…" until it is stored (found by Firefox).
- [x] Fixed: WebKit (Safari private browsing, Playwright's contexts) cannot store `Blob`s in IndexedDB, so nothing was saved there. Blob entries are now `{ id, bytes, type }`; older `{ id, blob }` entries are still read (tested).
- [x] Fixed test: the responsiveness check counted headless WebKit's delayed first animation frame; it now measures from the first frame and also checks timer delays.
- [x] Worked around: Playwright's Firefox crashes on `<section aria-labelledby>`; sections use `aria-label` (`AGENTS.md` §2).
- [x] E2E on Chromium 45/45 and Firefox 45/45 (Windows); WebKit 45/46 (1 skipped by design: the pre-Phase-6 Blob-format test, which WebKit's private contexts cannot set up) (Linux image). CI workflow for all three.
- [x] README: usage, scripts, deployment.
- [ ] Static build deployed — waiting on the hosting decision.


---

## Phase 7 plan — guided tour

Approved by the project owner on 2026-12-16 (`AGENTS.md` §4.8, §12). Built on 2026-12-17; WebKit run pending.

**Why no library:** driver.js or Shepherd would work under the CSP, but four steps do not justify a dependency, and the native `<dialog>` already gives focus handling, Esc and screen-reader semantics.

**Steps**

1. *Upload* — points at the drop zone: images to trace, or SVG files to edit; nothing leaves the device.
2. *Settings and Convert* — modes, Remove background, Convert (described if no image is loaded yet).
3. *Edit* — palette recolour, clicking a shape, text editing, undo/redo shortcuts.
4. *Download and Recent* — SVG/PNG downloads, and the Recent page that keeps work in this browser.

**Work items**

- [x] `preferences-store`: `tourSeen` (boolean, persisted, validated with Zod; old stored preferences default to `false`).
- [x] `src/features/tour/`: step definitions, `TourDialog` (native `<dialog>`, `showModal()`, labelled by the step title, step counter "2 of 4"), target highlight (outline + `scrollIntoView`, no motion when reduced motion is preferred), focus restore on close.
- [x] Start on first visit after hydration (never during an upload or conversion); **Tour** button in the header to replay (on the Recent page it opens the converter). Not started by itself when localStorage is blocked: "seen" could not be kept, so it would return on every visit.
- [x] Mobile: dialog docks to the bottom, or to the top when the highlighted section sits in the lower half after scrolling, so it never covers the section entirely.
- [ ] E2E (Chromium ✓, Firefox ✓, WebKit pending): first visit shows step 1; Next/Back/Skip by keyboard; Esc closes and it does not return after reload; replay from the header; axe passes with the dialog open; 390 px layout.
- [x] Docs: README usage section, session log. (The guide PDF was not regenerated; its config now starts with the tour seen.)

**Exit criteria:** see `AGENTS.md` §12, Phase 7.

---

## Project layout (target)

```text
src/app          pages (converter, history), layout, globals.css
src/features     upload, convert, editor, history, download, tour
src/workers      Web Worker entry points
src/lib          config, processing (decode, background removal, trace), svg (parse, sanitise)
src/storage      IndexedDB wrapper, schemas, migrations, quota helpers
src/store        global Zustand stores
src/types        shared domain types
tests/e2e        Playwright tests
```

---

## Reusable code from VectorForge

The full VectorForge app lives in the sibling folder `../vectorforge`. These parts can be copied and adapted (remove `server-only`, Node `Buffer` and Sharp usage):

| Need | Source in `../vectorforge` |
| ---- | -------------------------- |
| Format detection by signature | `src/server/validation/file-signature.ts` |
| BMP header reader and decoder | `src/server/conversion/preprocess/bmp-header.ts`, `bmp-decoder.ts` |
| Background removal (border flood fill) | `src/server/conversion/preprocess/remove-background.ts` |
| Downscale, denoise, colour quantisation, threshold | `src/server/conversion/preprocess/prepare-raster.ts` (uses Sharp; port to `OffscreenCanvas` and plain pixel loops) |
| Option → VTracer mapping | `src/server/conversion/engines/raster/vtracer.config.ts` |
| SVG allowlist sanitiser | `src/server/conversion/sanitize/svg-sanitizer.ts` |
| SVG parse / serialise, command pattern | `src/features/editor/document/`, `src/features/editor/history/commands.ts` |
| Limits and presets | `src/lib/config/limits.ts`, `src/lib/config/conversion-presets.ts` |
| Theme tokens | `src/app/globals.css` |

Copy only what the basic scope needs; the editor here is much smaller (no shape tools, point editing or layers).

---

## Working rules (quick reference)

- Read `AGENTS.md` first; it overrides anything else.
- Work phase by phase; don't start a phase before the previous one meets its exit criteria.
- Stage changes; don't commit unless asked.
- Never fake progress or features; keep scope to `AGENTS.md` §4.
- At the end of each session: update [Status](#status), tick checklist items, and add a [Session log](#session-log) entry.

---

## Session log

Newest first. One entry per working session: date, what was done, what is next, anything blocked.

### 2026-12-17 (Phase 7)

- Guided tour: `src/features/tour/` (steps, `useTourStore`, `TourDialog` on native `<dialog>`), `tourSeen` preference (Zod default `false` for older stored preferences), **Tour** button in the header, `data-tour` targets on the upload, settings, edit and download sections and the Recent link. No new dependencies.
- Which section a step points at is derived from the stores (no DOM reads during render); the effect only outlines, scrolls and docks the dialog. The editor's Ctrl/⌘+Z shortcuts ignore keys inside a dialog.
- Found while testing: Zustand `persist` does not attach `.persist` when localStorage is blocked, so the tour checks storage first.
- E2E: all tests start with the tour seen (`storageState` in `playwright.config.ts`, `tests/e2e/fixtures/preferences.ts`); `tests/e2e/tour.spec.ts` covers first visit, keyboard, Esc, Done, replay (also from Recent), old preferences, blocked storage and the 390 px layout; axe runs with the dialog open. Chromium 56/56, Firefox 56/56.
- **Next:** WebKit run in Docker, then close Phase 7.

### 2026-12-16 (Phase 6)

- Accessibility pass with axe-core (`@axe-core/playwright` 4.14.1, dev only), contrast fix, hints, shortcuts list; Firefox and WebKit added to the Playwright projects; Linux runner script and CI workflow; README usage and deployment.
- Firefox found a real save-status race (fixed) and a Playwright-Firefox crash on `aria-labelledby` sections (worked around). WebKit found that Blobs cannot be stored in IndexedDB in private sessions (fixed by storing bytes).
- WebKit: 45/46 (1 skipped by design: the pre-Phase-6 Blob-format test, which WebKit's private contexts cannot set up).
- **Blocked:** deployment needs a hosting decision.
- Added the product and technical guide (PDF, 15 pages, generated from the real build) and the Phase 7 plan (guided tour, approved by the owner).

### 2026-12-16 (Phase 5)

- Phase 5 done: SVG/PNG download, recent conversions page with reopen, download, delete, clear all, limit and storage usage.
- No new dependencies. The smoke test now checks the navigation instead of the old page heading (each page has its own heading; the product name is in the shared header).
- Checked layout at 1280 px and 390 px: no horizontal scroll.
- **Next:** Phase 6 — polish and release.

### 2026-12-16 (Phase 4)

- Phase 4 done: SVG import, editor model and commands, canvas, colour/background/text panels, undo/redo, edits saved to IndexedDB.
- No new dependencies. Existing tests now read the result from the inline canvas instead of an `<img>`.
- Checked layout at 1280 px and 390 px: no horizontal scroll.
- **Next:** Phase 5 — download and history.

### 2026-12-16 (Phase 3)

- Phase 3 done: background removal with tolerance and preview, transparency handling for VTracer, labelled sliders.
- Preview of a 12 MP image in Colour mode takes about 0.9 s. Layout checked at 1280 px and 390 px.
- No new dependencies.
- **Next:** Phase 4 — basic editing.

### 2026-12-16 (Phase 2)

- Phase 2 done: VTracer loader and sync script, convert worker and client (cancel, timeout), preprocessing with per-mode budgets, three modes and settings, sanitise + SVGO + `viewBox`, DOMPurify, status UI, result preview next to the original, records with settings and results.
- Dependencies added (exact, each ≥ 14 days old): `@visioncortex/vtracer` 1.0.0, `svgo` 4.1.0, `dompurify` 3.5.1.
- Ran the whole suite once on Firefox and WebKit ahead of Phase 6: Firefox found three bugs (fixed, see Decisions); WebKit on Windows lacks worker `OffscreenCanvas` (test-environment gap, needs macOS/Linux).
- Checked layout at 1280 px and 390 px: no horizontal scroll.
- **Next:** Phase 3 — background removal.

### 2026-12-16

- Phase 1 done: upload (signature detection, header dimension checks, re-encoding in `src/workers/import.worker.ts`), IndexedDB storage (`src/storage/`), `useConverterStore` and `useHistoryStore`, upload panel and storage status line.
- Decisions: uploads run in their own import worker, separate from the future convert worker (`AGENTS.md` §6, §8 updated). SVG uploads are declined with a message until the sanitiser lands in Phase 2. Persistent storage is requested after the first saved upload.
- Turbopack only compiles workers written as the literal `new Worker(new URL(...), { type: "module" })` expression. It also copies the worker's `.ts` source into `out/_next/static/media/`; the file is unused and harmless.
- Verified: typecheck and lint clean; 18 Playwright tests pass on Chromium against the static build (Firefox and WebKit come in Phase 6).
- Verified `@visioncortex/vtracer` 1.0.0 in a throwaway test site (Chromium, Firefox, WebKit): licence, size, worker + CSP, vector-only output, instant `terminate()`. It is a Node build, so it needs a small browser loader (details under Decisions). Playwright Firefox and WebKit are now installed locally.
- **Next:** Phase 2 — wasm loader, convert worker, preprocessing, three modes, sanitiser + SVGO, status, cancel, timeout.

### 2026-12-15

- Phase 0 done. Next.js 16.4.6 (`output: "export"`), React 19.3.1, Tailwind 4.3.5 with the theme tokens, Zustand 5.1.0, Zod 4.6.7, Lucide 1.85.0, Playwright 1.65.2, ESLint 10.16.0, TypeScript 5.9.3 — all pinned, each at least two weeks old.
- Reference store `usePreferencesStore` (localStorage via `persist`, validated with Zod on rehydrate). Central limits in `src/lib/config/limits.ts`.
- CSP in `src/lib/config/security.ts` (meta tag in production builds) and host headers in `serve.json`.
- Decisions: git on `develop` (local only); no unit tests at all (`AGENTS.md` §11 updated).
- Verified: typecheck and lint clean; `npm run build` writes `out/`; 3 Playwright tests pass on Chromium against `out/` served by `serve` (page loads under the CSP with no console errors, 404 page, no cross-origin requests).
- Folders from `AGENTS.md` §8 are created when first used rather than as empty placeholders.
- ESLint 10 is outside the declared peer range of some `eslint-config-next` plugins (npm warns); lint runs fine, same as the main VectorForge repo.
- **Next:** Phase 1 — upload and storage.

### 2026-12-13

- Created the project folder with `AGENTS.md` (specification and phases), `CLAUDE.md` and this README.
- Scope agreed: basic converter only — convert, remove background, change colours, change text, download, recent conversions. No backend, no queue service, no authentication; browser storage only.
- **Next:** resolve the open decisions, then start Phase 0.
