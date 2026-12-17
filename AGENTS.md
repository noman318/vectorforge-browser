# VectorForge Browser — AGENTS.md

> **Purpose:** The authoritative product specification, architecture guide and coding-agent instruction manual for VectorForge Browser. Every coding agent must read and follow it before making changes.

---

# 1. Project Overview

## Product Identity

- **Product name:** VectorForge Browser
- **Category:** Basic image-to-SVG converter with simple editing
- **Application type:** Browser-only web application — static files, no backend
- **Framework:** Next.js (static export), TypeScript, Tailwind CSS

## Product Vision

A simple tool that converts an image into an SVG and lets the user make a few basic changes before downloading it. Open it, use it, leave — no account, no sign-up, no server.

The application provides exactly four things:

1. **Convert** a raster image (PNG, JPEG, WebP, BMP) into real SVG vector paths.
2. **Remove the background** of the image before tracing.
3. **Change colours** of the traced shapes.
4. **Change text** in SVG files that contain text elements.

Plus the essentials around them: upload, preview, undo/redo, download, and a list of recent conversions kept in the browser.

## Product Principles

- **Simple first.** Every feature must be usable without instructions. If a feature needs a tutorial, it is too complex for this product.
- **Private by design.** Files never leave the device. No network requests except loading the app's own static files.
- **Real vectors.** Output is traced paths, never a bitmap embedded in an SVG.
- **Honest.** No fake progress, no fake limits, no features that are not implemented.
- **Small and fast.** Minimal dependencies; heavy code (the tracer) loads only when needed.

## Explicitly Out of Scope

Do not build these unless the project owner changes this document:

- Backend of any kind: API routes, Route Handlers, Server Actions, databases, server storage.
- Queue services (BullMQ, Redis or similar) and background job servers.
- Accounts, authentication, sync across devices, sharing links.
- PDF, EPS, AI, Figma or other document imports.
- Advanced editing: shape tools, path/point editing, grouping, layers management beyond a simple list, multi-document workflows.
- Analytics, tracking or third-party scripts.

---

# 2. Technology Stack

| Category | Technology |
| -------- | ---------- |
| Framework | Next.js stable, App Router, `output: "export"` (static files only) |
| Language | TypeScript, strict mode |
| UI | React |
| Styling | Tailwind CSS only |
| Icons | Lucide |
| State | Zustand |
| Validation | Zod (for anything read back from browser storage or files) |
| Tracing | VTracer compiled to WebAssembly, run in a Web Worker |
| Image processing | Browser image decoding, `OffscreenCanvas`, plain TypeScript pixel code |
| SVG optimisation | SVGO (browser build) |
| SVG sanitising | Allowlist sanitiser + DOMPurify |
| Browser storage | localStorage, sessionStorage, IndexedDB (via a thin wrapper) |
| E2E tests | Playwright |

## Framework Rules

1. Next.js with `output: "export"` only. The build must produce static files that run from any static file host.
2. **No server code:** no `app/api`, no Route Handlers, no Server Actions, no `server-only` modules, no middleware/proxy, no runtime environment secrets.
3. Pages may be Server Components at build time, but all interactive features are Client Components.
4. Heavy work (decoding, background removal, tracing, optimisation) runs in a **Web Worker**, never on the main thread.
5. Use stable releases. A dependency version must be at least two weeks old. Verify the WebAssembly VTracer build (licence, size, browser support, cancellation) before adopting it.
6. No network calls at runtime other than the app's own static assets. The Content Security Policy uses `connect-src 'self'`.
7. Internal `next/link`s use `prefetch={false}`: Next.js 16's static export writes segment prefetch files under a different path than its client requests, so prefetching 404s on a plain static host. Navigation itself works.
8. Label landmark sections with `aria-label`, not `aria-labelledby`: Playwright's Firefox (build 1572) crashes the page when computing names of `<section>`s labelled by a heading ID. Both give the same accessible name.

## TypeScript Rules

- Strict mode; no `any`. Use `unknown` at boundaries (files, storage, worker messages) and narrow it.
- Validate everything read from storage with Zod — stored data may be old or corrupted. Import `z` from `@/lib/validation` (configured `jitless`, so Zod never probes `eval` under the CSP); ESLint blocks direct `zod` imports.
- Worker messages are discriminated unions.
- Domain types stay independent of UI components.

---

# 3. Styling and UI

**Tailwind CSS is the only styling system.** No SCSS, CSS Modules, CSS-in-JS or component stylesheets. Global CSS (`src/app/globals.css`) holds only the Tailwind import, theme tokens and essential base styles.

Use the VectorForge theme tokens:

```css
@import "tailwindcss";

@theme {
  --color-vf-bg: #f5f6f7;
  --color-vf-surface: #ffffff;
  --color-vf-surface-muted: #f0f2f4;
  --color-vf-surface-inset: #e9edf0;
  --color-vf-text: #171a1d;
  --color-vf-text-secondary: #5f6872;
  --color-vf-text-tertiary: #87909a;
  --color-vf-border: #dfe3e7;
  --color-vf-border-strong: #c9d0d7;
  --color-vf-accent: #236b5b;
  --color-vf-accent-hover: #1b594b;
  --color-vf-accent-soft: #e7f1ed;
  --color-vf-on-accent: #ffffff;
  --color-vf-danger: #b42318;
  --color-vf-warning: #946200;
  --color-vf-success: #237a4b;
  --color-vf-info: #2563a6;
  --radius-vf-sm: 6px;
  --radius-vf-md: 10px;
  --radius-vf-lg: 14px;
  --shadow-vf-panel: 0 1px 2px rgb(16 24 40 / 5%);
  --shadow-vf-popover: 0 8px 28px rgb(16 24 40 / 12%);
}
```

## Design Direction

- Minimal, clean, functional. The image and the result get the most space.
- One screen flow: **upload → options → result → edit → download**.
- No dashboards, gradients, glassmorphism, fake statistics, decorative charts or emoji icons.
- Every control does something real and has hover, focus-visible, active, disabled, loading and error states.
- Icon-only buttons have accessible labels and tooltips.
- Monospace with tabular numbers for sizes and dimensions.
- Respect `prefers-reduced-motion`.
- Text meets WCAG AA contrast: use `vf-text-secondary` (5.7:1 on white) for small text; `vf-text-tertiary` (3.2:1) only for decorative icons. `tests/e2e/a11y.spec.ts` runs axe-core on every screen.
- **Responsive:** fully usable on desktop, tablet and phone — this product is simple enough to work everywhere.

---

# 4. Features

## 4.1 Upload

- Drag and drop or file picker; one image at a time (a short list of recent files is kept, see §4.6).
- Formats: PNG, JPEG, WebP, BMP. Detect the real format from the file's signature bytes, never the name or MIME type.
- Limits (central config, `src/lib/config/limits.ts`): 25 MB, 10,000 × 10,000 px. Lower the tracing budget automatically on low-memory devices (`navigator.deviceMemory`).
- Re-encode the decoded pixels (canvas) before storing — drops metadata and any appended payloads.
- Clear error messages for unsupported, corrupt, oversized or too-large images.
- SVG files may also be opened for editing (colours and text) — never traced. The import worker rejects DTD entities, runs the allowlist sanitiser (no optimisation, so structure and text stay intact), normalises the root to px `width`/`height` plus a `viewBox`, and stores the sanitised markup as the original (up to `UPLOAD_LIMITS.maxSvgBytes`).

## 4.2 Conversion

Three modes only, each with a sensible preset:

| Mode | Purpose |
| ---- | ------- |
| Colour | Logos, illustrations and general images |
| Black & white | Line art, signatures, sketches |
| Photo | Artistic approximation of photographs |

Basic settings, shown together:

- **Colours** (2–32) for Colour and Photo; **Threshold** for Black & white.
- **Detail** (low / medium / high) — maps to VTracer speckle filtering and path precision.
- **Smoothness** (low / medium / high).
- **Remove background** (toggle, see §4.3).

Pipeline (in a Web Worker):

1. Decode → downscale to the tracing budget → optional background removal → colour quantisation or threshold.
2. VTracer (WebAssembly) traces the prepared pixels.
3. Sanitise → SVGO optimise → set `viewBox` and the original dimensions.
4. Store the result; show it next to the original.

Status is honest: *Preparing → Tracing → Optimizing → Done*, with an indeterminate indicator. **Cancel** terminates the worker. A timeout (default 120 s) also terminates it with a clear message.

## 4.3 Background Removal

- Runs before tracing, on the prepared pixels.
- Method: flood fill from the image border, using the dominant border colour, with a **tolerance** slider; removed pixels become transparent so no background shapes are traced.
- Images that are already transparent keep their transparency.
- Preview the effect before converting (a quick low-resolution preview is acceptable).
- Limitation to state honestly in the UI: works best on plain or near-plain backgrounds; it is not AI subject detection.

## 4.4 Change Colours

- After conversion, show the **palette** of colours used in the SVG as swatches.
- Clicking a swatch opens a colour picker; the change applies to **every shape with that colour** (global recolour).
- Clicking a shape on the canvas selects it; its fill can be changed individually.
- Option to set a background colour for the whole SVG, or leave it transparent.
- Undo/redo for every change.

## 4.5 Change Text

- Applies to SVGs that contain `<text>` / `<tspan>` elements (opened SVG files; traced images contain no text, since tracing turns letters into shapes — say so in the UI).
- List the text elements; edit their content in a field; change their fill colour, font size and font family (from a short list of web-safe fonts).
- Edits update the canvas immediately and are undoable.

## 4.6 Recent Conversions

- The last conversions (default 20) are kept in the browser: original, result, settings, edits.
- Reopen, download or delete each one; **Clear all** removes everything. Reopening restores the image, settings, latest result and saved edits (not the undo history). The list lives on `/history` (`src/features/history/`).
- Lowering the recent-items limit deletes the oldest items immediately. Deleting the record of the image that is open keeps the image open, marked as no longer saved.
- Show storage used and available (`navigator.storage.estimate()`).
- Request persistent storage (`navigator.storage.persist()`) after the first conversion so the browser does not silently evict data.

## 4.7 Download

- **SVG** (as edited) and **PNG** (rendered through canvas at 1×, 2× or 4×, longest edge ≤ 4096 px).
- File names derive from the original name (`logo.png` → `logo.svg`; PNG at 2× → `logo@2x.png`).
- Both are made from the editor model, so they match the canvas. PNG rendering draws the SVG through an `<img>` onto a canvas on the main thread: workers cannot decode SVG images, and the size cap keeps it short.

## 4.8 Basic Help

- Short inline hints next to controls.
- A small keyboard shortcuts list: Ctrl/⌘+Z undo, Ctrl/⌘+Shift+Z redo, Esc deselects.
- **Guided tour** (added by the project owner, 2026-12-16; Phase 7): a short first-visit tour of four steps — *Upload*, *Settings and Convert*, *Edit*, *Download and Recent*. Rules:
  - No library: built on the native `<dialog>` element (focus handling, Esc, screen-reader semantics come with it) and Tailwind.
  - Shown once on the first visit; **Skip** or Esc ends it; a **Tour** link in the header replays it. "Seen" is a preference (`usePreferencesStore`, localStorage).
  - Each step points at the real section (scrolled into view, highlighted with an outline) and says in one or two sentences what it does. Steps whose section is not on screen yet (e.g. Edit before a conversion) describe it instead of pointing at it.
  - Fully keyboard operable (Next, Back, Skip; focus returns to where it was), respects `prefers-reduced-motion`, fits a 390 px phone screen, meets the same axe checks as the rest of the app.
  - Never blocks the app: no uploads or edits happen inside the tour, and it never shows again once skipped or finished.
  - Does not start by itself when localStorage is unavailable (the "seen" choice could not be kept, so it would return on every visit); the **Tour** button still opens it.
  - Implementation: `src/features/tour/` (steps, `useTourStore`, `TourDialog`). Sections are marked with `data-tour="…"` and `TOUR_TARGET_CLASSES`. E2E tests start with the tour seen (`storageState` in `playwright.config.ts`); tests that need the first visit use an empty state.

---

# 5. Browser Storage Architecture

There is no backend. All persistence uses browser storage, behind small typed modules in `src/storage/`. Components never call storage APIs directly.

| Storage | Holds | Notes |
| ------- | ----- | ----- |
| **IndexedDB** | Conversion records (metadata, settings, status), original image blobs, result SVG text, edit state | Database `vectorforge-browser`, versioned schema with migrations. Accessed through one wrapper module. |
| **localStorage** | User preferences (default mode, PNG scale, recent-items limit) | Only via Zustand `persist`. Small values only. |
| **sessionStorage** | Per-tab UI state (e.g. which panel is open) | Optional; lost when the tab closes. |
| **In memory** | The current editing session, object URLs | Object URLs are revoked when no longer shown. |

## Storage Rules

1. **IndexedDB object stores:** `conversions` (records, indexed by `createdAt`), `blobs` (originals, results and edits, keyed by ID). Keep binary data out of records. Blob entries are `{ id, bytes: ArrayBuffer, type }`, not `Blob`s: WebKit cannot store Blobs in IndexedDB in private sessions. Entries written before Phase 6 (`{ id, blob }`) are still read.
2. Every read is validated with Zod; invalid records are skipped and reported, never crash the app.
3. Handle failures: storage blocked (private browsing), quota exceeded (`QuotaExceededError`), eviction. The app must still convert and download when storage is unavailable — it just cannot remember anything, and says so.
4. Enforce the recent-items limit; delete the oldest records and their blobs together.
5. Never store unsanitised SVG.
6. Schema changes require a version bump and a migration. (Adding optional record fields or enum values that old records still satisfy is not a schema change.)
7. No cookies. Nothing is sent anywhere.
8. Edits are saved as the serialised edited SVG in its own blob (`record.edited`), shortly after each change. A new conversion result deletes the edits made to the previous one. Undo history is not stored.

---

# 6. Processing Architecture (no backend, no queue service)

- **No BullMQ, Redis or any server queue.** Conversion runs entirely in the browser.
- One conversion runs at a time in a **dedicated Web Worker** (`src/workers/convert.worker.ts`). Starting a new conversion while one runs asks the user to cancel the current one first.
- Uploads are validated, decoded and re-encoded in a separate small **import worker** (`src/workers/import.worker.ts`, timeout `JOB_LIMITS.importTimeoutMs`), so cancelling a conversion never kills an upload. Create workers with the literal `new Worker(new URL("…", import.meta.url), { type: "module" })` form; other shapes are not bundled.
- The main thread talks to the worker with typed messages:

```ts
type WorkerRequest =
  | { type: "convert"; id: string; image: ArrayBuffer; options: ConversionOptions }
  | { type: "previewBackground"; id: string; image: ArrayBuffer; mode: ConversionMode; tolerance: number };

type WorkerResponse =
  | { type: "status"; id: string; stage: "preparing" | "tracing" | "optimizing" }
  | { type: "done"; id: string; svg: string; width: number; height: number; ms: number }
  | { type: "preview"; id: string; pixels: ArrayBuffer; width: number; height: number; removed: number; color: string | null }
  | { type: "error"; id: string; code: ConversionErrorCode; message: string };
```

- The background preview runs the same preparation as the conversion (decode, downscale to the mode's budget, removal, alpha hardening), so it shows exactly the pixels that are traced. It carries `mode` because each mode has its own budget.
- **Transparency:** alpha is hardened to 0 or 255 before tracing. VTracer traces transparent pixels as black unless enough of them sit on a few sampled rows, so colour modes add a 1 px transparent border (the `viewBox` is offset by it) and black & white paints transparent pixels white (`src/lib/processing/background.ts`).
- **Cancel / timeout:** `worker.terminate()` and create a fresh worker for the next job. This is the only reliable way to stop WebAssembly mid-trace.
- The WebAssembly module is lazy-loaded the first time a conversion starts. `@visioncortex/vtracer` ships a Node-only loader, so `npm run vtracer:sync` copies its `.wasm` and generates a browser loader into `src/lib/processing/vtracer/` (committed; regenerate after upgrading).
- Sanitising runs in the worker as an SVGO plugin (no DOM needed), in the same pass as optimisation; DOMPurify is the second pass on the main thread before rendering. The editor parses its model from DOMPurify's output and renders it inline with React; `<use>` is allowed through DOMPurify only with links inside the document.
- Job states: `idle → preparing → tracing → optimizing → done`, or `failed` / `cancelled`. Never fake progress.
- If the tab closes during a conversion, the record is left as `interrupted` and the user can retry it.

---

# 7. Editor Model

Keep the editor deliberately small:

```ts
export interface SvgDocument {
  width: number;
  height: number;
  viewBox: string;
  background: string | null; // null = transparent
  elements: SvgElement[];
}

export type SvgElement =
  | { kind: "shape"; id: string; tag: "path" | "rect" | "circle" | "ellipse" | "polygon" | "polyline" | "line"; attrs: Record<string, string>; fill: string | null; stroke: string | null }
  | { kind: "text"; id: string; content: string; fill: string | null; fontSize: number; fontFamily: string; attrs: Record<string, string> }
  | { kind: "group"; id: string; attrs: Record<string, string>; children: SvgElement[] };
```

Commands (plain data, pure apply/revert, deterministic undo/redo):

- `RecolorCommand` — every element with colour A → colour B.
- `ChangeFillCommand` — one element's fill.
- `ChangeTextCommand` — text content.
- `ChangeTextStyleCommand` — text fill, size, family.
- `SetBackgroundCommand` — document background.

Continuous changes (dragging in a colour picker) merge into one undo step. Pointer interactions stay local to components; only the final value is committed.

Implementation notes (`src/features/editor/`, store `src/store/editor-store.ts`):

- Additions to the sketch above, needed for real SVG files: `attrs` on the document (root attributes such as an inherited `fill`); a `raw` element kind for markup the editor does not model (`defs`, gradients, `use`), kept verbatim; text elements nest (`<tspan>` runs; loose text between runs becomes a `plain` run saved as bare text again); text `fontSize` / `fontFamily` may be `null` (inherited). Groups keep their paint in `attrs`.
- The structure never changes after parsing, so editor IDs (`e1`, `e2`, … in document order) are stable. Inline `style` is folded into attributes when parsing.
- The palette and recolouring use each shape's effective colour (inherited through groups; default black), normalised to `#rrggbb`; recolouring sets explicit fills/strokes on the affected shapes. Gradients, `none` and translucent colours are not listed.
- Merging: changes with the same merge key while an interaction is open replace the top undo step, rebuilt from the document before it — so a dragged picker recolours exactly the shapes that had the original colour.
- The background is written as a full-size first `<rect id="vf-background">` and read back as the background when parsing.

---

# 8. Project Structure

```text
vectorforge-browser/
├── public/
│   └── wasm/                 # VTracer WebAssembly (if not bundled)
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── app-header.tsx    # product name and navigation (both pages)
│   │   ├── page.tsx          # the converter (single main screen)
│   │   ├── history/page.tsx  # recent conversions
│   │   ├── not-found.tsx
│   │   └── globals.css
│   ├── features/
│   │   ├── upload/
│   │   ├── convert/          # options, status, worker client
│   │   ├── editor/           # canvas, palette, text panel, commands
│   │   ├── history/
│   │   ├── download/
│   │   └── tour/             # guided tour (§4.8)
│   ├── workers/
│   │   ├── convert.worker.ts # entry point only; logic lives in src/lib/processing
│   │   └── import.worker.ts  # upload validation and re-encoding (entry point only)
│   ├── lib/
│   │   ├── config/           # limits, presets
│   │   ├── processing/       # decode, background removal, quantise, threshold, trace, optimise
│   │   │   └── vtracer/      # GENERATED browser loader + .wasm (scripts/sync-vtracer.mjs)
│   │   └── svg/              # parse, serialise, sanitise
│   ├── storage/              # IndexedDB wrapper, schemas, migrations, quota helpers
│   ├── store/                # global Zustand stores
│   └── types/
├── tests/
│   └── e2e/
├── AGENTS.md
├── CLAUDE.md
├── next.config.ts            # output: "export", security headers documented for the host
├── package.json
└── tsconfig.json
```

Feature-specific stores live in `src/features/<feature>/store/`.

---

# 9. State Management

**Zustand for all shared client state.** No Redux, Jotai, MobX or React Context as a store.

- One store per domain (`useConverterStore`, `useEditorStore`, `useHistoryStore`, `usePreferencesStore`).
- `create<State>()(...)` curried form; separate `State` and `Actions` interfaces.
- Read through selectors; use `useShallow` for objects and arrays. Never subscribe to the whole store.
- Immutable updates; derived values in pure helpers.
- `devtools` in development with named actions.
- `persist` (localStorage) **only** for preferences. Conversions and images go to IndexedDB through `src/storage/`, never into a persisted store.
- No `File`, `Blob`, `ImageBitmap`, `Worker` or object URLs in stores — keep them in refs or a module-level map keyed by ID.
- Every store has a `reset()` action.

### Required comments

1. File-level comment: what the store owns, what it must **not** own, which components use it.
2. Each state field: meaning, units, valid range.
3. Each action: what it changes, side effects, invariants.
4. Any non-obvious selector or middleware choice: why.

---

# 10. Security and Privacy

- No network access at runtime beyond the app's own files; CSP `default-src 'self'`, `connect-src 'self'`, `img-src 'self' blob: data:`, `worker-src 'self' blob:`, plus `'wasm-unsafe-eval'` for WebAssembly.
- Imported SVG is sanitised with an allowlist (elements, attributes, CSS properties); DTD entities rejected; scripts, event handlers, external references and `<foreignObject>` removed. DOMPurify runs as a second pass before rendering.
- Uploaded rasters are re-encoded from decoded pixels.
- Validate image dimensions before full decoding to avoid decompression bombs.
- Results are rendered from sanitised markup only.
- No cookies, no analytics, no third-party scripts or fonts loaded at runtime.

---

# 11. Testing

- **No unit tests.** The project owner decided (2026-12-15) to skip unit testing entirely: no Vitest, no unit test files. Correctness is covered by TypeScript strict mode, lint and the E2E suite.
- **E2E (Playwright):** upload → convert → recolour → edit text → download; background removal; cancel; reload keeps recent conversions; clear all; storage blocked still allows convert and download; offline use not required in version 1.
- Every phase ends with typecheck, lint, the E2E tests that exist so far and a static build served from a plain static server.

---

# 12. Delivery Phases

| Phase | Name | Delivers | Exit criteria |
| ----- | ---- | -------- | ------------- |
| 0 | Foundation | Next.js static export, Tailwind theme, Zustand conventions, Playwright, CSP | `next build` outputs static files that work from a static file server with no Node runtime |
| 1 | Upload and storage | Drop zone, format detection, limits, re-encoding; IndexedDB wrapper, schema, Zod validation, quota and persistence handling; preferences in localStorage | Uploads validated; records and blobs survive reload; private mode and quota errors handled |
| 2 | Conversion | Web Worker, WebAssembly VTracer (verified), preprocessing, three modes, SVGO + sanitiser, status, cancel, timeout | Every mode produces vector-only SVG; cancel stops tracing immediately; UI stays responsive |
| 3 | Background removal | Border flood fill with tolerance, preview, transparency kept | Plain-background images trace without background shapes; preview matches result |
| 4 | Basic editing | SVG model, palette recolour, single-shape fill, background colour, text editing (content, colour, size, font), undo/redo | Recolour and text edits apply, undo and redo deterministically, and survive reload |
| 5 | Download and history | SVG and PNG download; recent conversions list, reopen, delete, clear all, storage usage | Downloads match the canvas; history limit enforced; clear all removes every record and blob |
| 6 | Polish and release | Responsive layout, accessibility pass, inline help, shortcuts list, README, E2E suite | All E2E tests pass on Chromium, Firefox and WebKit; static build deployed |
| 7 | Guided tour | First-visit tour (§4.8): four steps on native `<dialog>`, skip/replay, "seen" preference, keyboard and screen-reader support, mobile layout, E2E | Tour shows once on first visit, can be skipped and replayed, is fully keyboard operable, passes axe on all three engines, and never shows again after skip or finish |

Rules for every phase:

- Do not start a phase until the previous phase's exit criteria pass.
- Never fake features or progress.
- Keep this document up to date when a decision changes.
