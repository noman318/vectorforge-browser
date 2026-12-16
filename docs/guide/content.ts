/**
 * Content of the VectorForge Browser guide (how it works, walkthrough and
 * technical decisions), as print HTML. Rendered to PDF by
 * `build-guide.spec.ts` with screenshots of the real static build.
 */

export interface GuideImages {
  /** Data URL of the screenshot `name`. */
  (name: string): string;
}

/** `wide`: full width; `medium`: up to 95 mm tall; `narrow`: phone screenshots. */
const figure = (src: string, caption: string, size: "wide" | "medium" | "narrow" = "wide") => `
  <figure class="${size}">
    <img src="${src}" alt="" />
    <figcaption>${caption}</figcaption>
  </figure>`;

const decision = (title: string, choice: string, why: string, instead: string) => `
  <div class="decision">
    <h3>${title}</h3>
    <p><b>Decision.</b> ${choice}</p>
    <p><b>Why.</b> ${why}</p>
    <p class="muted"><b>Instead of.</b> ${instead}</p>
  </div>`;

const STYLE = `
  @page { size: A4; margin: 18mm 16mm 20mm; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", Arial, Helvetica, sans-serif; color: #171a1d; font-size: 10.5pt; line-height: 1.5; margin: 0; }
  h1 { font-size: 26pt; margin: 0 0 6pt; letter-spacing: -0.02em; }
  h2 { font-size: 16pt; margin: 0 0 8pt; padding-bottom: 4pt; border-bottom: 2px solid #236b5b; color: #1b594b; }
  h3 { font-size: 11.5pt; margin: 12pt 0 4pt; }
  p { margin: 0 0 6pt; }
  ul, ol { margin: 0 0 8pt; padding-left: 16pt; }
  li { margin-bottom: 2pt; }
  code { font-family: Consolas, "Courier New", monospace; font-size: 9pt; background: #f0f2f4; padding: 0 3pt; border-radius: 3pt; }
  .muted { color: #5f6872; }
  section { page-break-before: always; }
  section.first { page-break-before: auto; }
  .cover { height: 245mm; display: flex; flex-direction: column; justify-content: center; }
  .cover .tag { color: #236b5b; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; font-size: 10pt; }
  .cover .lead { font-size: 13pt; color: #5f6872; max-width: 140mm; }
  .cover .meta { margin-top: 24pt; font-size: 10pt; color: #5f6872; }
  .cover img { margin-top: 18pt; width: 100%; border: 1px solid #dfe3e7; border-radius: 8pt; }
  figure { margin: 8pt 0 12pt; page-break-inside: avoid; }
  figure img { display: block; max-width: 100%; border: 1px solid #dfe3e7; border-radius: 6pt; }
  figure.narrow img { max-height: 150mm; margin: 0 auto; }
  figure.medium img { max-height: 95mm; margin: 0 auto; }
  figure.wide img { width: 100%; }
  figcaption { font-size: 9pt; color: #5f6872; margin-top: 4pt; }
  .row { display: flex; gap: 10pt; align-items: flex-start; }
  .row > figure { flex: 1; }
  .step { page-break-inside: avoid; margin-bottom: 6pt; }
  .step h3 { color: #1b594b; }
  table { width: 100%; border-collapse: collapse; margin: 6pt 0 10pt; font-size: 9.5pt; page-break-inside: avoid; }
  th, td { border: 1px solid #dfe3e7; padding: 4pt 6pt; text-align: left; vertical-align: top; }
  th { background: #f0f2f4; }
  .decision { border-left: 3px solid #236b5b; padding: 2pt 0 2pt 10pt; margin: 0 0 10pt; page-break-inside: avoid; }
  .decision h3 { margin-top: 0; }
  .decision p { margin-bottom: 3pt; }
  .arch { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8pt; margin: 8pt 0 12pt; }
  .box { border: 1.5px solid #c9d0d7; border-radius: 6pt; padding: 6pt 8pt; font-size: 9pt; background: #fff; }
  .box b { display: block; font-size: 10pt; margin-bottom: 2pt; }
  .box.main { border-color: #236b5b; background: #e7f1ed; grid-column: span 3; }
  .box.store { border-color: #2563a6; background: #eef4fb; grid-column: span 3; }
  .flow { display: flex; flex-wrap: wrap; gap: 4pt; align-items: center; margin: 6pt 0 10pt; font-size: 9pt; }
  .flow span { border: 1px solid #c9d0d7; border-radius: 4pt; padding: 2pt 6pt; background: #f5f6f7; }
  .flow i { color: #87909a; font-style: normal; }
  .callout { background: #e7f1ed; border-radius: 6pt; padding: 8pt 10pt; margin: 8pt 0; page-break-inside: avoid; }
`;

export function guideHtml(img: GuideImages, date: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><title>VectorForge Browser — Guide</title><style>${STYLE}</style></head>
<body>

<section class="first cover">
  <div class="tag">Product and technical guide</div>
  <h1>VectorForge Browser</h1>
  <p class="lead">Convert images into real SVG vectors, remove backgrounds, change colours and text, and download — entirely in the browser. No account, no server, and files never leave the device.</p>
  <p class="meta">Version 0.1.0 · ${date} · Phases 0–6 delivered (deployment pending), Phase 7 planned</p>
  <img src="${img("04-result")}" alt="" />
</section>

<section>
  <h2>1. What the application does</h2>
  <p>VectorForge Browser is a small, focused tool with one screen flow: <b>upload → settings → result → edit → download</b>, plus a page of recent work.</p>
  <ul>
    <li><b>Convert</b> PNG, JPEG, WebP or BMP images (up to 25 MB and 10,000 × 10,000 px) into SVG made of traced paths — never a bitmap wrapped in SVG. Three modes: <i>Colour</i> (logos, illustrations), <i>Black &amp; white</i> (line art, signatures) and <i>Photo</i> (an artistic approximation).</li>
    <li><b>Remove the background</b> before tracing, with a tolerance slider and a live preview.</li>
    <li><b>Change colours</b>: recolour every shape of one colour, change one shape's fill, or add a background colour.</li>
    <li><b>Change text</b> in SVG files that contain text: wording, colour, size and font.</li>
    <li><b>Undo and redo</b> every edit; <b>download</b> SVG or PNG (1×, 2×, 4×); <b>reopen</b> recent work saved in the browser.</li>
  </ul>
  <h3>Principles</h3>
  <table>
    <tr><th>Principle</th><th>What it means in practice</th></tr>
    <tr><td>Private by design</td><td>All processing happens in the browser. The only network requests are the app's own static files; the Content Security Policy allows nothing else (<code>connect-src 'self'</code>).</td></tr>
    <tr><td>Real vectors</td><td>Output is traced paths, checked by tests: no <code>&lt;image&gt;</code>, no base64 data.</td></tr>
    <tr><td>Honest</td><td>Status shows real stages (<i>Preparing → Tracing → Optimizing</i>) with elapsed seconds, never fake percentages. Limitations are stated in the UI (e.g. background removal is not AI subject detection).</td></tr>
    <tr><td>Simple first</td><td>Every control has a short hint; there are no hidden modes or settings pages.</td></tr>
    <tr><td>Small and fast</td><td>Nine runtime dependencies; the tracer (WebAssembly) and the SVG optimiser load only when first needed.</td></tr>
  </table>
</section>

<section>
  <h2>2. Walkthrough</h2>
  <div class="step">
    <h3>Step 1 — Upload</h3>
    <p>Drop an image on the page or choose one. The real format is detected from the file's bytes (not its name), the size is checked before decoding, and the image is re-encoded so metadata and hidden payloads are dropped. SVG files open directly for editing instead.</p>
    ${figure(img("01-start"), "The empty converter: one drop zone, the accepted formats and limits, and the storage line at the bottom.")}
  </div>
  <div class="step">
    <h3>Step 2 — Choose settings</h3>
    <p>Pick a mode; each mode loads a sensible preset. <i>Colours</i> (or <i>Threshold</i> in Black &amp; white), <i>Detail</i> and <i>Smoothness</i> each explain themselves in one line.</p>
    ${figure(img("02-settings"), "Conversion settings with inline hints. Settings and uploads lock while a conversion runs.")}
  </div>
</section>

<section>
  <div class="step">
    <h3>Step 3 — Remove the background (optional)</h3>
    <p>Switch on <i>Remove background</i>. The app finds the most common colour on the image border and removes everything connected to the border within the chosen tolerance. The Original card switches to a preview on a checkerboard, and the settings say which colour was found and how much of the image it removes.</p>
    ${figure(img("03-background-original"), "Preview: the removed background shows as a checkerboard.", "medium")}
    ${figure(img("03-background-status"), "The detected colour and the share removed, with the tolerance slider.")}
  </div>
  <div class="step">
    <h3>Step 4 — Convert</h3>
    <p>Press <i>Convert to SVG</i>. Tracing runs in a background worker, so the page stays responsive; <i>Cancel</i> stops it immediately. The result appears next to the original with its shape count, size and dimensions.</p>
    ${figure(img("04-result"), "Original (left) and the traced SVG (right). Letters become shapes — tracing does not produce editable text. The insides of the letters keep the cream colour: they do not touch the border, so background removal leaves them (by design, so details inside a logo survive).")}
  </div>
</section>

<section>
  <div class="step">
    <h3>Step 5 — Change colours</h3>
    <p>The <i>Colours</i> palette lists every colour used. Pick a swatch, then a new colour: every shape drawn in it changes at once. Dragging the picker counts as a single undo step. <i>Background</i> adds a solid colour behind the drawing, or leaves it transparent.</p>
    ${figure(img("05-palette"), "The Edit panel after recolouring: undo/redo with the keyboard shortcuts list opened, palette, background and the selected-shape fill.")}
  </div>
  <div class="step">
    <h3>Step 6 — Change one shape</h3>
    <p>Click a shape in the result to select it (dashed outline) and change only its fill. Esc deselects.</p>
    ${figure(img("06-selection"), "A single shape selected and recoloured.", "medium")}
  </div>
</section>

<section>
  <div class="step">
    <h3>Step 7 — Edit text in SVG files</h3>
    <p>Open an SVG file that contains text. It is sanitised on import and never traced: the original appears on the left and the editable copy on the right. Every piece of text is listed with its wording, colour, size and font (a short list of web-safe fonts).</p>
    ${figure(img("07-svg-cards"), "An opened business-card SVG: original and edited copy side by side.")}
    ${figure(img("08-svg-text"), "The text list. Edits apply immediately and can be undone step by step.")}
  </div>
</section>

<section>
  <div class="step">
    <h3>Step 8 — Download</h3>
    <p>Download the SVG exactly as edited, or a PNG at 1×, 2× or 4× (the longest edge is limited to 4,096 px). File names follow the upload: <code>logo.png</code> → <code>logo.svg</code>, <code>logo@2x.png</code>.</p>
    ${figure(img("09-download"), "Downloads, with the PNG output size shown before downloading.")}
  </div>
  <div class="step">
    <h3>Step 9 — Recent work</h3>
    <p>The <i>Recent</i> page keeps the last 20 images (adjustable) in this browser with their settings, results and edits. Open an item to continue where you left off, download its SVG, delete it, or clear everything. Storage use and the browser's quota are shown at the bottom.</p>
    ${figure(img("10-recent"), "Recent conversions: thumbnails, status, mode and size, with Open, SVG and Delete.")}
  </div>
</section>

<section>
  <div class="step">
    <h3>On phones and tablets</h3>
    <p>The same flow works at phone width: cards stack vertically and every control stays reachable without horizontal scrolling.</p>
    <div class="row">
      ${figure(img("11-mobile-top"), "Phone (390 px): the edited SVG.", "narrow")}
      ${figure(img("12-mobile-edit"), "Phone: the Edit panel.", "narrow")}
    </div>
  </div>
</section>

<section>
  <h2>3. How it works</h2>
  <h3>Architecture</h3>
  <p>The app is a set of static files (HTML, JavaScript, CSS, one WebAssembly module). Everything below runs inside the user's browser tab.</p>
  <div class="arch">
    <div class="box main"><b>Main thread — React UI</b>Upload panel, settings, preview cards, editor canvas and panels, downloads, Recent page. State lives in four Zustand stores (converter, editor, history, preferences). Renders the SVG inline from the editor model.</div>
    <div class="box"><b>Import worker</b>Validates uploads: signature sniffing, header dimension check, PNG integrity, decode and re-encode. Sanitises SVG files (allowlist + root size).</div>
    <div class="box"><b>Convert worker</b>Decode → downscale to the mode's budget → background removal → alpha hardening → VTracer (WebAssembly) → sanitise + optimise (SVGO) → <code>viewBox</code>. Also makes background previews.</div>
    <div class="box"><b>Main-thread helpers</b>DOMPurify second pass, editor parse/serialise, PNG rendering through a canvas, file downloads.</div>
    <div class="box store"><b>Browser storage — <code>src/storage/</code></b>IndexedDB <code>vectorforge-browser</code>: <code>conversions</code> (records: settings, status, sizes; validated with Zod on every read) and <code>blobs</code> (originals, results, edits as bytes). localStorage: preferences. No cookies; nothing leaves the device.</div>
  </div>

  <h3>The conversion pipeline</h3>
  <div class="flow">
    <span>Upload</span><i>→</i><span>Signature &amp; size checks</span><i>→</i><span>Decode &amp; re-encode</span><i>→</i><span>Save original</span><i>→</i><span>Downscale to budget</span><i>→</i><span>Remove background</span><i>→</i><span>Harden alpha</span><i>→</i><span>VTracer (WASM)</span><i>→</i><span>Sanitise + SVGO</span><i>→</i><span>DOMPurify</span><i>→</i><span>Editor model</span><i>→</i><span>Save result</span>
  </div>
  <ul>
    <li><b>Budgets.</b> Images are traced at up to 2 MP (Colour), 1 MP (Photo) or 4 MP (Black &amp; white) — 1 MP on low-memory devices — and scaled back to the original size with the SVG <code>viewBox</code>. The budgets come from measurements: trace time grows faster than pixel count (8–9 MP photos took 30–145 s).</li>
    <li><b>Cancel and timeout.</b> WebAssembly cannot be interrupted, so Cancel (and the 120 s timeout) terminate the worker and the next job gets a fresh one. Measured: cancel completes in well under 2 s.</li>
    <li><b>Transparency.</b> Alpha is hardened to fully transparent or opaque. Measured on VTracer 1.0.0: transparent pixels are traced as black unless enough of them sit on a few sampled rows, so colour modes add a 1 px transparent border (hidden by the <code>viewBox</code>) and Black &amp; white paints transparent pixels white.</li>
  </ul>

  <h3>The editor</h3>
  <ul>
    <li>SVG markup is parsed once into an immutable model (shapes, text runs, groups, and untouched "raw" parts such as gradients). The canvas renders the model with React; each element is memoised, so an edit re-renders only what changed. Measured: a 10,000-shape SVG opens in about 1.3 s and recolours at 35–45 ms per frame while dragging.</li>
    <li>Every edit is a command that stores the values before and after (<i>recolour</i>, <i>change fill</i>, <i>change text</i>, <i>change text style</i>, <i>set background</i>). Undo applies <i>before</i>, redo applies <i>after</i>: results are identical every time — the tests compare the drawing byte for byte.</li>
    <li>The edited SVG is saved to IndexedDB 300 ms after each change. Downloads are serialised from the same model, so they match the canvas (tested pixel by pixel).</li>
  </ul>

  <h3>Security and privacy</h3>
  <ul>
    <li>Content Security Policy: <code>default-src 'self'</code>, <code>connect-src 'self'</code>, WebAssembly allowed, no third-party scripts, fonts or analytics. Embedded as a <code>&lt;meta&gt;</code> tag and documented for the host as headers (<code>serve.json</code>).</li>
    <li>SVG is sanitised twice: an allowlist (elements, attributes, CSS properties; only in-document links; DTD entities rejected) in the worker, then DOMPurify before rendering. A hostile test file with scripts, event handlers, <code>foreignObject</code>, external images and <code>javascript:</code> links comes out clean and triggers no network request.</li>
    <li>Raster uploads are re-encoded from decoded pixels (metadata and appended data dropped), and dimensions are checked from the header before decoding (decompression-bomb defence).</li>
    <li>Storage failures never block work: in private mode or with a full quota the app still converts and downloads, and says that nothing is being remembered.</li>
  </ul>

  <h3>Quality: what is tested</h3>
  <table>
    <tr><th>Area</th><th>End-to-end tests (Playwright, against the static build)</th></tr>
    <tr><td>Upload</td><td>Format detection by bytes, BMP/JPEG/WebP/SVG, rejections (unsupported, empty, oversized, too many pixels, corrupt, SVG entities, size-less or malformed SVG), metadata stripped.</td></tr>
    <tr><td>Conversion</td><td>All three modes produce vector-only SVG; cancel stops immediately with a responsive page; timeout; results survive reload.</td></tr>
    <tr><td>Background</td><td>Plain backgrounds disappear; tolerance works on noisy backgrounds; preview matches the result (&gt; 98 % of pixels); transparency and holes kept.</td></tr>
    <tr><td>Editing</td><td>Palette recolour, merged picker drags, single-shape fill, background, text content/colour/size/font; undo and redo exact; edits saved; SVG sanitising.</td></tr>
    <tr><td>Download &amp; history</td><td>SVG and PNG match the canvas; PNG size cap; reopen with edits; delete; clear all leaves no data; limit enforced; older storage format still readable.</td></tr>
    <tr><td>Storage &amp; platform</td><td>Blocked storage, full quota, invalid records, CSP, no outside requests, 404 page, accessibility (axe-core, WCAG 2.1 A/AA) on every screen.</td></tr>
  </table>
  <p><b>Results:</b> Chromium 46/46 and Firefox 46/46 (Windows); WebKit 45/46 in Playwright's Linux image (one test skipped by design: it needs the old storage format, which WebKit's private sessions cannot write). Typecheck and lint clean.</p>
</section>

<section>
  <h2>4. Technical decisions and why</h2>
  ${decision("Browser-only static site", "Next.js with <code>output: \"export\"</code>; no API routes, server actions, database or queue.", "Privacy is the product: files never leave the device, so there is nothing to secure on a server, no hosting cost beyond static files, and the app works on any static host.", "A backend that converts on the server (privacy risk, running costs) or a queue service such as BullMQ/Redis.")}
  ${decision("VTracer compiled to WebAssembly", "<code>@visioncortex/vtracer</code> 1.0.0 in a Web Worker, with its own browser loader generated by <code>npm run vtracer:sync</code>.", "Real colour tracing with stacked shapes (Potrace only does black and white), MIT licensed, fast enough in WebAssembly, and verified for size, browser support and cancellation before adoption.", "Potrace (monochrome only), a JavaScript tracer (much slower), or server-side tracing.")}
  ${decision("Two workers; cancel by terminating", "An import worker for uploads and a convert worker for tracing and previews; Cancel and the timeout call <code>worker.terminate()</code>.", "Heavy work never blocks the page, and terminating is the only reliable way to stop WebAssembly mid-trace. Keeping uploads in their own worker means cancelling a conversion never kills an upload.", "Cooperative cancellation (impossible inside WebAssembly) or one shared worker.")}
  ${decision("Measured tracing budgets per mode", "Downscale to 2 MP (Colour), 1 MP (Photo), 4 MP (Black &amp; white); 1 MP on low-memory devices; scale back with <code>viewBox</code>.", "Measured on real photos: tracing time grows faster than pixel count. The budgets keep typical images within seconds and far from the 120 s timeout without visible loss at display size.", "Tracing at full size (minutes on large photos) or one global limit.")}
  ${decision("Border flood fill for background removal", "Find the dominant border colour, flood-fill from every border pixel within a tolerance; the preview runs the exact same preparation.", "Predictable, instant (≈ 0.9 s on 12 MP), private and dependency-free; the preview matches the traced result. The UI says plainly that it works best on plain backgrounds.", "AI segmentation models (tens of MB to download, slower, harder to explain) or colour keying of all matching pixels (would punch holes in the subject).")}
  ${decision("Sanitise twice", "An allowlist SVGO plugin in the worker (also used for imported SVG files), then DOMPurify on the main thread before rendering.", "Two independent sanitisers: a bug in one is not exploitable through the other. The allowlist removes everything unknown instead of chasing known-bad patterns.", "A single sanitiser, or a denylist.")}

  ${decision("An editor model instead of editing markup", "Parse once into an immutable model; render it inline with React, memoised per element; serialise for saving and downloading.", "Edits become small, testable data changes; only changed elements re-render (fast with thousands of traced paths); the canvas, the saved file and downloads all come from one source.", "Editing the SVG DOM directly (hard to undo reliably) or re-rendering markup on every change (slow on large traces).")}
  ${decision("Commands with before and after values", "Every edit stores its old and new values; continuous changes (dragging a picker) merge into one step rebuilt from the state before it.", "Undo and redo are exact and deterministic, and a dragged picker recolours exactly the shapes that had the original colour — not shapes that happened to match an intermediate colour.", "Snapshots of the whole document per step (memory-heavy) or recomputing commands on undo.")}
  ${decision("Save edits as an SVG, not the undo history", "The edited document is saved as its own blob shortly after each change; a new conversion replaces it.", "Reopening shows exactly what the user had, with a simple, robust format. Undo history would grow large and is rarely needed after a reload.", "Persisting every command (large, fragile across versions).")}
  ${decision("IndexedDB with validation; bytes instead of Blobs", "Two object stores, Zod validation on every read, one transaction for each record and its files; files stored as <code>{ id, bytes, type }</code>.", "Old or corrupted data never crashes the app. Records and files are written together or not at all. WebKit cannot store Blobs in private sessions — found by the WebKit tests — while byte arrays work everywhere; older entries remain readable.", "localStorage (too small), storing Blobs directly, or trusting stored data.")}
  ${decision("Zustand, Tailwind, Zod — and few dependencies", "Four small stores with documented rules (no files, images or workers in state); Tailwind with fixed theme tokens; Zod in jitless mode; nine runtime dependencies, each pinned and at least two weeks old.", "Simple shared state without boilerplate; one consistent styling system; validation that works under a strict CSP (Zod's default mode probes <code>eval</code>). Few, pinned dependencies keep the bundle small and supply-chain risk low.", "Redux or Context as a store, CSS-in-JS, unpinned versions.")}
  ${decision("End-to-end tests only, on three engines", "Playwright against the built static site served with production headers; Chromium, Firefox and WebKit (WebKit in Playwright's Linux image); axe-core accessibility scans.", "The project owner chose to skip unit tests; E2E tests check what users actually get, including the CSP, workers and storage. Running all three engines found three real bugs (a save-status race, the WebKit storage issue and a browser crash with one labelling pattern).", "Unit tests (declined by the owner) or a single browser.")}
  ${decision("Accessibility built in and checked", "Labelled controls, keyboard operation, visible focus, reduced-motion support, AA contrast; axe-core runs on every screen.", "Accessibility is cheaper to keep than to retrofit. The scans found low-contrast small text, which was fixed (3.2:1 → 5.7:1).", "A manual check at the end only.")}
  ${decision("Small platform workarounds, documented", "Internal links do not prefetch; landmark sections use <code>aria-label</code>.", "Next.js 16's static export names prefetch files differently from what its client requests (404s on a plain host); Playwright's Firefox crashes on sections labelled by a heading reference. Both workarounds are invisible to users and recorded in <code>AGENTS.md</code>.", "Leaving console errors or test crashes unexplained.")}
</section>

<section>
  <h2>5. Limitations and what is next</h2>
  <h3>Known limitations</h3>
  <ul>
    <li>Background removal removes the border colour; it does not detect the subject. It works best on plain or near-plain backgrounds.</li>
    <li>Traced images contain no editable text — letters become shapes. Text editing applies to SVG files that contain <code>&lt;text&gt;</code>.</li>
    <li>Undo history is not kept after a reload; the edited result is.</li>
    <li>Selecting an individual shape needs a pointer; everything else (palette, text, background, downloads) works by keyboard.</li>
    <li>Data lives in one browser on one device; there is no sync (by design).</li>
  </ul>
  <h3>Remaining and planned work</h3>
  <table>
    <tr><th>Item</th><th>Status</th></tr>
    <tr><td>Deploy the static build (Phase 6 exit criterion)</td><td>Waiting on the hosting decision. Recommended: Cloudflare Pages or Netlify, which can send the security headers; GitHub Pages works but cannot send custom headers.</td></tr>
    <tr><td>CI for all three engines</td><td>Workflow ready (<code>.github/workflows/ci.yml</code>); runs once pushed.</td></tr>
    <tr><td>Phase 7 — guided tour</td><td>Planned (approved 2026-12-16): four first-visit steps — Upload, Settings and Convert, Edit, Download and Recent — on the native <code>&lt;dialog&gt;</code>, no library; skip and replay; keyboard and screen-reader support; tested on all three engines.</td></tr>
  </table>
  <div class="callout"><b>Reproducing this guide.</b> <code>npm run docs:guide</code> builds the app, captures every screenshot from the real static build with Playwright and renders this PDF (<code>docs/guide/</code>).</div>
</section>

</body></html>`;
}
