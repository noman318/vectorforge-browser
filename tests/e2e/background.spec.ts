import { expect, test, type Page } from "@playwright/test";

import { readStorage, uploadAndSave, waitForStorageCheck } from "./fixtures/app";
import { makeLogoPng, makeRgbaPng } from "./fixtures/images";

const convertButton = (page: Page) => page.getByRole("button", { name: /^Convert (to SVG|again)$/ });
const settings = (page: Page) => page.getByRole("region", { name: "Conversion settings" });
const removeSwitch = (page: Page) => settings(page).getByRole("switch", { name: /Remove background/ });
const previewCanvas = (page: Page) => page.getByRole("img", { name: "Background removal preview" });

async function chooseMode(page: Page, label: string): Promise<void> {
  await settings(page).getByText(label, { exact: true }).click();
  await expect(settings(page).getByRole("radio", { name: label })).toBeChecked();
}

async function convert(page: Page): Promise<void> {
  await convertButton(page).click();
  await expect(page.getByText(/^Done in \d+\.\d s$/)).toBeVisible({ timeout: 30_000 });
}

/** The latest stored result SVG of the only record. */
async function storedSvg(page: Page): Promise<string> {
  await expect.poll(async () => (await readStorage(page)).records[0]?.status).toBe("done");
  const stored = await readStorage(page);
  const blobId = stored.records[0]?.result?.blobId;
  const svg = stored.blobs.find((blob) => blob.id === blobId)?.text;
  if (!svg) throw new Error("No stored SVG result");
  return svg;
}

/** Fill colours used in `svg`, as `[r, g, b]`. */
function fills(svg: string): [number, number, number][] {
  return [...svg.matchAll(/fill="#([0-9a-f]{3}|[0-9a-f]{6})"/gi)].map(([, hex = ""]) => {
    const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join("") : hex;
    return [0, 2, 4].map((start) => parseInt(full.slice(start, start + 2), 16)) as [number, number, number];
  });
}

const isWhitish = ([r, g, b]: [number, number, number]) => r > 200 && g > 200 && b > 200;
const isBlackish = ([r, g, b]: [number, number, number]) => r < 60 && g < 60 && b < 60;

/** Alpha of the rendered result at the given fractions of its width and height. */
function resultAlphaAt(page: Page, points: [number, number][]): Promise<number[]> {
  return page.getByRole("img", { name: "Traced SVG result" }).evaluate(async (image: HTMLImageElement, points) => {
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No 2D context");
    context.drawImage(image, 0, 0);
    return points.map(
      ([fx, fy]) =>
        context.getImageData(Math.floor(fx * canvas.width), Math.floor(fy * canvas.height), 1, 1).data[3] ?? -1,
    );
  }, points);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await waitForStorageCheck(page);
});

test("a plain background is removed before tracing", async ({ page }) => {
  await uploadAndSave(page, { name: "logo.png", mimeType: "image/png", buffer: makeLogoPng(200, 150) });

  // Without removal the white background is traced as a shape.
  await convert(page);
  expect(fills(await storedSvg(page)).some(isWhitish)).toBe(true);

  await removeSwitch(page).check();
  await expect(previewCanvas(page)).toBeVisible();
  await expect(page.getByRole("img", { name: "Uploaded image logo.png" })).toBeHidden();
  await expect(settings(page).getByRole("status", { name: "Background removal" })).toContainText(/Background #ffffff: removes \d+ % of the image\./);

  await convert(page);
  const svg = await storedSvg(page);
  const colors = fills(svg);
  expect(colors.length).toBeGreaterThanOrEqual(2);
  expect(colors.some(isWhitish)).toBe(false);
  expect(svg).toMatch(/viewBox="1 1 200 150"/); // transparent padding, see background.ts
  expect(svg).toContain('width="200"');

  // Corners are transparent; the disc and the square are drawn.
  const [corner, otherCorner, disc, square] = await resultAlphaAt(page, [
    [0.02, 0.02],
    [0.98, 0.98],
    [0.3, 0.5],
    [0.72, 0.5],
  ]);
  expect([corner, otherCorner]).toEqual([0, 0]);
  expect([disc, square]).toEqual([255, 255]);

  // Turning removal off shows the original again.
  await removeSwitch(page).uncheck();
  await expect(previewCanvas(page)).toHaveCount(0);
  await expect(page.getByRole("img", { name: "Uploaded image logo.png" })).toBeVisible();
});

test("tolerance decides how much of a noisy background is removed", async ({ page }) => {
  await uploadAndSave(page, {
    name: "scan.png",
    mimeType: "image/png",
    buffer: makeLogoPng(200, 150, { background: [235, 230, 220], noise: 12 }),
  });
  await removeSwitch(page).check();
  const status = settings(page).getByRole("status", { name: "Background removal" });
  const removedPercent = async () => {
    // NaN (never passes) until the preview is ready, so `expect.poll` keeps trying.
    if (await page.getByText("Updating preview…").isVisible()) return Number.NaN;
    const match = /removes (less than 1|\d+) %/.exec((await status.textContent()) ?? "");
    if (!match) return Number.NaN;
    return match[1] === "less than 1" ? 0 : Number(match[1]);
  };

  const tolerance = settings(page).getByRole("slider", { name: "Tolerance" });
  await tolerance.fill("0");
  await expect(settings(page).getByText("0 %", { exact: true })).toBeVisible();
  await expect.poll(removedPercent).toBeLessThan(5);

  await tolerance.fill("15");
  // Background is about 70 % of the image.
  await expect.poll(removedPercent).toBeGreaterThan(60);
});

test("the preview matches the traced result", async ({ page }) => {
  await uploadAndSave(page, {
    name: "scan.png",
    mimeType: "image/png",
    buffer: makeLogoPng(240, 180, { background: [240, 240, 235], noise: 8 }),
  });
  await removeSwitch(page).check();
  await expect(previewCanvas(page)).toBeVisible();
  await expect(page.getByText("Updating preview…")).toHaveCount(0);
  await convert(page);

  // Compare transparency pixel by pixel at the preview's (traced) size.
  const mismatch = await page.evaluate(async () => {
    const preview = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Background removal preview"]');
    const result = document.querySelector<HTMLImageElement>('img[alt="Traced SVG result"]');
    if (!preview || !result) throw new Error("Preview or result missing");
    await result.decode();
    const { width, height } = preview;
    const expected = preview.getContext("2d")?.getImageData(0, 0, width, height).data;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!expected || !context) throw new Error("No 2D context");
    context.drawImage(result, 0, 0, width, height);
    const actual = context.getImageData(0, 0, width, height).data;
    let different = 0;
    for (let offset = 3; offset < actual.length; offset += 4) {
      if ((expected[offset] ?? 0) > 127 !== (actual[offset] ?? 0) > 127) different++;
    }
    return different / (width * height);
  });
  // Only curve-smoothed edges may differ.
  expect(mismatch).toBeLessThan(0.02);
});

test("transparent images keep their transparency, including holes", async ({ page }) => {
  // A red ring with a transparent hole, on a transparent background.
  const ring = (x: number, y: number): [number, number, number, number] => {
    const distance = (x - 80) ** 2 + (y - 60) ** 2;
    return distance < 20 ** 2 ? [0, 0, 0, 0] : distance < 45 ** 2 ? [200, 30, 30, 255] : [0, 0, 0, 0];
  };
  await uploadAndSave(page, { name: "ring.png", mimeType: "image/png", buffer: makeRgbaPng(160, 120, ring) });

  for (const mode of ["Colour", "Photo"]) {
    await chooseMode(page, mode);
    await convert(page);
    expect(fills(await storedSvg(page)).some(isBlackish)).toBe(false);
    // Hole and corner transparent, ring drawn.
    expect(await resultAlphaAt(page, [[0.5, 0.5], [0.02, 0.02], [0.5, 0.2]])).toEqual([0, 0, 255]);
  }

  // Black & white: a dark ring on transparency; transparent areas stay empty.
  await uploadAndSave(page, {
    name: "dark-ring.png",
    mimeType: "image/png",
    buffer: makeRgbaPng(160, 120, (x, y) => {
      const [, , , alpha] = ring(x, y);
      return [20, 20, 20, alpha];
    }),
  });
  await chooseMode(page, "Black & white");
  await convert(page);
  expect(await resultAlphaAt(page, [[0.5, 0.5], [0.02, 0.02], [0.5, 0.2]])).toEqual([0, 0, 255]);
});
