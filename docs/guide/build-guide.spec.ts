import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { uploadAndSave, waitForStorageCheck } from "../../tests/e2e/fixtures/app";
import { guideHtml } from "./content";

// Run from the repository root (`npm run docs:guide`).
const OUTPUT = path.resolve("docs", "VectorForge-Browser-Guide.pdf");
const SHOTS = path.resolve("docs", "guide", "screenshots");

const BUSINESS_CARD = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="340" viewBox="0 0 600 340">
  <rect width="600" height="340" rx="24" fill="#fdfaf4"/>
  <rect width="16" height="340" fill="#236b5b"/>
  <circle cx="510" cy="92" r="46" fill="#f2b134"/>
  <text x="56" y="120" font-family="Georgia, serif" font-size="44" fill="#1f2a44">Ada Lovelace</text>
  <text x="56" y="166" font-family="Arial, Helvetica, sans-serif" font-size="22" fill="#5f6872">Analyst &amp; <tspan fill="#236b5b" font-weight="bold">Programmer</tspan></text>
  <text x="56" y="282" font-family="'Courier New', Courier, monospace" font-size="18" fill="#1f2a44">ada@example.com</text>
</svg>`;

/** A logo on a slightly noisy cream background, drawn by the browser. */
async function demoLogo(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(async () => {
    const width = 640;
    const height = 400;
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No 2D context");
    const background = context.createImageData(width, height);
    let seed = 11;
    const random = () => ((seed = (seed * 1103515245 + 12345) >>> 0) >>> 16) / 65536;
    for (let offset = 0; offset < background.data.length; offset += 4) {
      const vary = (random() * 2 - 1) * 6;
      background.data[offset] = 244 + vary;
      background.data[offset + 1] = 238 + vary;
      background.data[offset + 2] = 226 + vary;
      background.data[offset + 3] = 255;
    }
    context.putImageData(background, 0, 0);
    context.fillStyle = "#236b5b";
    context.beginPath();
    context.roundRect(70, 90, 220, 220, 36);
    context.fill();
    context.fillStyle = "#f2b134";
    context.beginPath();
    context.arc(180, 200, 62, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#1f2a44";
    context.font = "bold 92px Arial, Helvetica, sans-serif";
    context.fillText("Forge", 320, 236);
    const blob = await canvas.convertToBlob({ type: "image/png" });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let text = "";
    for (const byte of bytes) text += String.fromCharCode(byte);
    return btoa(text);
  });
  return Buffer.from(base64, "base64");
}

test("build the guide PDF", async ({ page, browser }) => {
  await mkdir(SHOTS, { recursive: true });
  const images = new Map<string, string>();
  const shot = async (name: string, target: Page | Locator) => {
    const buffer = await target.screenshot({ animations: "disabled" });
    await writeFile(path.join(SHOTS, `${name}.png`), buffer);
    images.set(name, `data:image/png;base64,${buffer.toString("base64")}`);
  };
  const region = (name: string) => page.getByRole("region", { name, exact: true });
  const edit = () => region("Edit SVG");

  await page.setViewportSize({ width: 1280, height: 760 });
  await page.goto("/");
  await waitForStorageCheck(page);
  await shot("01-start", page);

  // Raster flow.
  await uploadAndSave(page, { name: "forge-logo.png", mimeType: "image/png", buffer: await demoLogo(page) });
  await shot("02-settings", region("Conversion settings"));

  await page.getByRole("switch", { name: /Remove background/ }).check();
  const status = region("Conversion settings").getByRole("status", { name: "Background removal" });
  await expect(status).toContainText(/removes \d+ %/);
  await expect(page.getByText("Updating preview…")).toHaveCount(0);
  await shot("03-background-original", region("Original"));
  await shot("03-background-status", status.locator("xpath=../.."));

  await page.getByRole("button", { name: "Convert to SVG" }).click();
  await expect(page.getByText(/^Done in/)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("img", { name: "Traced SVG result" })).toBeVisible();
  await shot("04-result", region("Original").locator(".."));

  // Recolour the green badge, open the shortcuts list.
  const swatches = edit().getByRole("list", { name: "Colours used" }).getByRole("button");
  const labels = await swatches.evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label") ?? ""));
  const green = labels.find((label) => {
    const [r, g, b] = [1, 3, 5].map((start) => parseInt(label.slice(start, start + 2), 16)) as [number, number, number];
    return g > r + 40 && g > b;
  });
  await edit().getByRole("button", { name: green ?? labels[0] ?? "" }).click();
  await edit().getByLabel(/^New colour for/).fill("#7c3aed");
  await edit().getByText("Keyboard shortcuts").click();

  // Select the yellow circle and give it its own colour.
  const canvas = page.getByRole("img", { name: "Traced SVG result" });
  const box = await canvas.boundingBox();
  if (!box) throw new Error("No canvas");
  await canvas.click({ position: { x: box.width * (180 / 640), y: box.height * (200 / 400) } });
  await edit().getByLabel(/^Fill of the selected/).fill("#ef4444");
  await expect(edit().getByRole("status", { name: "Edits" })).toHaveText("Edits saved in this browser");
  await shot("05-palette", edit());
  await shot("06-selection", region("SVG result"));
  await page.keyboard.press("Escape");
  await shot("09-download", region("Download"));

  // SVG file with text.
  await uploadAndSave(page, { name: "business-card.svg", mimeType: "image/svg+xml", buffer: Buffer.from(BUSINESS_CARD) });
  const first = edit().getByRole("group", { name: "Text 1" });
  await first.getByLabel("Text").fill("Grace Hopper");
  await first.getByLabel("Colour").fill("#236b5b");
  await first.getByLabel("Font").selectOption({ label: "Trebuchet MS" });
  await page.getByText("Edits saved in this browser").waitFor();
  await shot("07-svg-cards", region("Original").locator(".."));
  await shot("08-svg-text", edit().getByRole("region", { name: "Text", exact: true }));

  // Phone.
  await page.setViewportSize({ width: 390, height: 844 });
  const scrollToTop = (target: Locator) => target.evaluate((element) => element.scrollIntoView({ block: "start" }));
  await scrollToTop(region("Edited SVG"));
  await shot("11-mobile-top", page);
  await scrollToTop(edit());
  await shot("12-mobile-edit", page);

  // Recent conversions.
  await page.setViewportSize({ width: 1280, height: 640 });
  await page.getByRole("link", { name: "Recent" }).click();
  await expect(page.getByRole("list", { name: "Saved items" }).getByRole("listitem")).toHaveCount(2);
  await page.waitForTimeout(500); // thumbnails decode
  await shot("10-recent", page);

  // Render the PDF in a fresh page.
  const pdfPage = await browser.newPage();
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  await pdfPage.setContent(
    guideHtml((name) => {
      const src = images.get(name);
      if (!src) throw new Error(`Missing screenshot ${name}`);
      return src;
    }, date),
    { waitUntil: "load" },
  );
  await pdfPage.pdf({
    path: OUTPUT,
    format: "A4",
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: "<span></span>",
    footerTemplate:
      '<div style="width:100%;font-size:8px;color:#87909a;padding:0 16mm;display:flex;justify-content:space-between;font-family:Arial"><span>VectorForge Browser — product and technical guide</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
    margin: { top: "16mm", bottom: "18mm", left: "16mm", right: "16mm" },
  });
  await pdfPage.close();
});
