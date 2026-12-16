import { expect, test, type Locator, type Page } from "@playwright/test";

import { readStorage, uploadAndSave, waitForStorageCheck } from "./fixtures/app";
import { makeLogoPng, type UploadFile } from "./fixtures/images";

const editPanel = (page: Page) => page.getByRole("region", { name: "Edit SVG" });
const tracedCanvas = (page: Page) => page.getByRole("img", { name: "Traced SVG result" });
const svgCanvas = (page: Page) => page.getByRole("img", { name: "Edited SVG" });
const undoButton = (page: Page) => editPanel(page).getByRole("button", { name: "Undo" });
const redoButton = (page: Page) => editPanel(page).getByRole("button", { name: "Redo" });

/** Canvas markup without the selection outline, to compare document states. */
const drawing = (canvas: Locator) =>
  canvas.evaluate((svg) => {
    const clone = svg.cloneNode(true) as Element;
    clone.querySelector("[data-vf-overlay]")?.remove();
    return clone.innerHTML;
  });

/** Fill colours drawn on the canvas. */
const canvasFills = (canvas: Locator) =>
  canvas.evaluate((svg) =>
    Array.from(svg.querySelectorAll("[data-vf-id]"), (element) => element.getAttribute("fill") ?? ""),
  );

const hexToRgb = (hex: string) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)) as [number, number, number];

/** Sets a colour input the way a dragged picker does: `input` events, then one `change` at the end. */
async function dragColor(input: Locator, values: string[]): Promise<void> {
  await input.evaluate((element: HTMLInputElement, values) => {
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    for (const value of values) {
      setValue?.call(element, value);
      element.dispatchEvent(new Event("input", { bubbles: true }));
    }
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }, values);
}

/** Text of a stored blob of the only record. */
async function storedBlobText(page: Page, kind: "original" | "result" | "edited"): Promise<string | undefined> {
  const stored = await readStorage(page);
  const blobId = stored.records[0]?.[kind]?.blobId;
  return stored.blobs.find((blob) => blob.id === blobId)?.text;
}

async function convertLogo(page: Page): Promise<void> {
  await uploadAndSave(page, { name: "logo.png", mimeType: "image/png", buffer: makeLogoPng(200, 150) });
  await page.getByRole("button", { name: "Convert to SVG" }).click();
  await expect(page.getByText(/^Done in \d+\.\d s$/)).toBeVisible({ timeout: 30_000 });
  await expect(tracedCanvas(page)).toBeVisible();
  await expect(editPanel(page)).toBeVisible();
}

const TEXT_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 120" width="300" height="120">
  <rect width="300" height="120" fill="#eeeeee"/>
  <text x="10" y="40" font-size="24" fill="#333333" font-family="Georgia, serif">Hello</text>
  <text x="10" y="90" style="font-size:20px"><tspan fill="#ff0000">Red</tspan> and <tspan font-weight="bold">bold</tspan></text>
</svg>`;

const svgFile = (name: string, svg: string): UploadFile => ({
  name,
  mimeType: "image/svg+xml",
  buffer: Buffer.from(svg),
});

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await waitForStorageCheck(page);
});

test("recolouring a palette colour changes every shape in it, with undo and redo", async ({ page }) => {
  await convertLogo(page);
  await expect(editPanel(page)).toContainText("Traced images contain no editable text");
  const canvas = tracedCanvas(page);
  const original = await drawing(canvas);

  // The reddest swatch is the disc.
  const swatches = editPanel(page).getByRole("list", { name: "Colours used" }).getByRole("button");
  const labels = await swatches.evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label") ?? ""));
  const red = labels
    .map((label) => label.slice(0, 7))
    .sort((a, b) => {
      const [ar, ag] = hexToRgb(a);
      const [br, bg] = hexToRgb(b);
      return br - bg - (ar - ag);
    })[0];
  if (!red) throw new Error("No palette");
  expect((await canvasFills(canvas)).filter((fill) => fill === red).length).toBeGreaterThan(0);

  await editPanel(page).getByRole("button", { name: new RegExp(`^${red},`) }).click();
  await editPanel(page).getByLabel(/^New colour for \d+ shapes?$/).fill("#00ff00");
  let fills = await canvasFills(canvas);
  expect(fills).toContain("#00ff00");
  expect(fills).not.toContain(red);
  const recoloured = await drawing(canvas);
  await expect(editPanel(page).getByRole("button", { name: /^#00ff00,/ })).toHaveAttribute("aria-pressed", "true");

  // Undo and redo give back exactly the same drawing.
  await undoButton(page).click();
  expect(await drawing(canvas)).toBe(original);
  await redoButton(page).click();
  expect(await drawing(canvas)).toBe(recoloured);
  await page.keyboard.press("Control+Z");
  expect(await drawing(canvas)).toBe(original);
  await page.keyboard.press("Control+Shift+Z");
  expect(await drawing(canvas)).toBe(recoloured);
  await expect(redoButton(page)).toBeDisabled();

  // Dragging the picker through several colours is one undo step from green.
  await dragColor(editPanel(page).getByLabel(/^New colour for/), ["#123456", "#654321", "#abcdef"]);
  fills = await canvasFills(canvas);
  expect(fills).toContain("#abcdef");
  expect(fills).not.toContain("#00ff00");
  await undoButton(page).click();
  expect(await drawing(canvas)).toBe(recoloured);
  await redoButton(page).click();

  // Saved with the record; the traced result itself is kept as it was.
  await expect(editPanel(page).getByRole("status", { name: "Edits" })).toHaveText("Edits saved in this browser");
  await expect(page.getByText("Converting again makes a new result")).toBeVisible();
  await page.reload();
  await expect(page.getByText("1 recent item saved in this browser")).toBeVisible();
  const edited = await storedBlobText(page, "edited");
  expect(edited).toContain('fill="#abcdef"');
  expect(edited).not.toContain(`fill="${red}"`);
  expect(await storedBlobText(page, "result")).toContain(`fill="${red}"`);
});

test("one shape's fill and the background colour can be changed", async ({ page }) => {
  await convertLogo(page);
  const canvas = tracedCanvas(page);

  // Click the blue square: only it changes.
  const box = await canvas.boundingBox();
  if (!box) throw new Error("No canvas box");
  await canvas.click({ position: { x: box.width * 0.72, y: box.height * 0.5 } });
  const fill = editPanel(page).getByLabel("Fill of the selected shape");
  await expect(fill).toBeVisible();
  const before = await canvasFills(canvas);
  await fill.fill("#ffaa00");
  const after = await canvasFills(canvas);
  expect(after.filter((value, index) => value !== before[index])).toEqual(["#ffaa00"]);
  await expect(canvas.locator("[data-vf-overlay]")).toHaveAttribute("visibility", "visible");

  await page.keyboard.press("Escape");
  await expect(editPanel(page).getByText("Click a shape in the SVG to change only its fill.")).toBeVisible();
  await expect(canvas.locator("[data-vf-overlay]")).toHaveAttribute("visibility", "hidden");

  // Background: a colour, then transparent again; both undoable.
  const background = editPanel(page).getByRole("group", { name: "Background" });
  const backgroundRect = canvas.locator(":scope > rect").first();
  await background.getByRole("radio", { name: "Colour" }).check();
  await expect(backgroundRect).toHaveAttribute("fill", "#ffffff");
  await background.getByLabel("Background colour").fill("#112233");
  await expect(backgroundRect).toHaveAttribute("fill", "#112233");
  await background.getByRole("radio", { name: "Transparent" }).check();
  await expect(canvas.locator(":scope > rect")).toHaveCount(0);
  await undoButton(page).click();
  await expect(backgroundRect).toHaveAttribute("fill", "#112233");

  await expect(editPanel(page).getByRole("status", { name: "Edits" })).toHaveText("Edits saved in this browser");
  const edited = await storedBlobText(page, "edited");
  expect(edited).toMatch(/^<svg [^>]*><rect id="vf-background" x="0" y="0" width="200" height="150" fill="#112233"\/>/);
  expect(edited).toContain('fill="#ffaa00"');

  // A new conversion replaces the result and drops the edits made to the old one.
  await page.getByRole("button", { name: "Convert again" }).click();
  await expect(page.getByText(/^Done in/)).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await readStorage(page)).records[0]?.edited).toBeUndefined();
  expect(await canvasFills(canvas)).not.toContain("#ffaa00");
  await expect(undoButton(page)).toBeDisabled();
});

test("text in an opened SVG can be edited, undone and redone, and survives reload", async ({ page }) => {
  await uploadAndSave(page, svgFile("card.svg", TEXT_SVG));
  await expect(page.getByRole("region", { name: "Conversion settings" })).toHaveCount(0);
  const originalCard = page.getByRole("region", { name: "Original" });
  await expect(originalCard).toContainText("SVG");
  await expect(originalCard).toContainText("300 × 120 px");
  const canvas = svgCanvas(page);
  await expect(canvas).toBeVisible();
  const original = await drawing(canvas);

  const first = editPanel(page).getByRole("group", { name: "Text 1" });
  await expect(editPanel(page).getByRole("group", { name: /^Text \d$/ })).toHaveCount(4); // Hello, Red, " and ", bold
  await expect(editPanel(page).getByRole("group", { name: "Text 2" }).getByLabel("Text")).toHaveValue("Red");

  await first.getByLabel("Text").fill("Hi there");
  await expect(canvas.locator("text").first()).toHaveText("Hi there");
  await first.getByLabel("Colour").fill("#0000ff");
  await first.getByLabel("Size (px)").fill("32");
  await first.getByLabel("Size (px)").blur();
  await first.getByLabel("Font").selectOption({ label: "Courier New" });
  const text = canvas.locator("text").first();
  await expect(text).toHaveAttribute("fill", "#0000ff");
  await expect(text).toHaveAttribute("font-size", "32");
  await expect(text).toHaveAttribute("font-family", "'Courier New', Courier, monospace");
  const edited = await drawing(canvas);

  // Four steps: content, colour, size, font.
  for (let step = 0; step < 4; step++) await undoButton(page).click();
  await expect(undoButton(page)).toBeDisabled();
  expect(await drawing(canvas)).toBe(original);
  await expect(first.getByLabel("Text")).toHaveValue("Hello");
  for (let step = 0; step < 4; step++) await redoButton(page).click();
  expect(await drawing(canvas)).toBe(edited);

  await expect(editPanel(page).getByRole("status", { name: "Edits" })).toHaveText("Edits saved in this browser");
  await page.reload();
  await expect(page.getByText("1 recent item saved in this browser")).toBeVisible();
  const saved = await storedBlobText(page, "edited");
  expect(saved).toContain(">Hi there</text>");
  expect(saved).toContain('fill="#0000ff" font-size="32" font-family="\'Courier New\', Courier, monospace"');
  // Loose text between runs is saved as text again, not wrapped in a new element.
  expect(saved).toContain('<tspan fill="#ff0000">Red</tspan> and <tspan font-weight="bold">bold</tspan>');
  expect(await storedBlobText(page, "original")).toContain(">Hello</text>");
});

test("opened SVG files are sanitised and never load anything", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    // The app's own files and blob URLs are fine; anything else is not.
    if (/^https?:/.test(request.url()) && !request.url().startsWith("http://localhost")) requests.push(request.url());
  });
  const hostile = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="100" height="100" onload="alert(1)">
    <script>alert(2)</script>
    <defs><circle id="dot" r="10" fill="#00aa00"/></defs>
    <use href="#dot" x="50" y="50"/>
    <use href="https://evil.example/sprite.svg#a"/>
    <image href="https://evil.example/pixel.png" width="10" height="10"/>
    <foreignObject width="10" height="10"><div>html</div></foreignObject>
    <a href="javascript:alert(3)"><rect width="20" height="20" fill="#0000ff" onclick="alert(4)"/></a>
    <rect x="30" width="20" height="20" style="fill:url(https://evil.example/x)"/>
  </svg>`;
  await uploadAndSave(page, svgFile("hostile.svg", hostile));
  const canvas = svgCanvas(page);
  await expect(canvas).toBeVisible();

  const stored = (await storedBlobText(page, "original")) ?? "";
  for (const text of [stored, await canvas.innerHTML()]) {
    expect(text).not.toMatch(/script|onload|onclick|foreignObject|<image|evil\.example|javascript:/i);
  }
  expect(stored).toContain('href="#dot"');
  await expect(canvas.locator("use")).toHaveCount(1);
  // The link became a plain group; its rectangle is still drawn and editable.
  await expect(editPanel(page).getByRole("button", { name: /^#0000ff,/ })).toBeVisible();
  expect(requests).toEqual([]);
});
