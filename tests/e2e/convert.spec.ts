import { expect, test, type Page } from "@playwright/test";

import { readStorage, upload, uploadAndSave, waitForStorageCheck } from "./fixtures/app";
import { makeNoisePng, makePng } from "./fixtures/images";

const MODES = [
  { label: "Colour", stored: "color" },
  { label: "Black & white", stored: "blackWhite" },
  { label: "Photo", stored: "photo" },
] as const;

const convertButton = (page: Page) => page.getByRole("button", { name: /^Convert (to SVG|again)$/ });
const settings = (page: Page) => page.getByRole("region", { name: "Conversion settings" });

async function chooseMode(page: Page, label: string): Promise<void> {
  await settings(page).getByText(label, { exact: true }).click();
  await expect(settings(page).getByRole("radio", { name: label })).toBeChecked();
}

/** The stored result SVG of the only record. */
async function storedSvg(page: Page): Promise<string> {
  const stored = await readStorage(page);
  const blobId = stored.records[0]?.result?.blobId;
  const svg = stored.blobs.find((blob) => blob.id === blobId)?.text;
  if (!svg) throw new Error("No stored SVG result");
  return svg;
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await waitForStorageCheck(page);
});

for (const mode of MODES) {
  test(`${mode.label} mode produces a vector-only SVG`, async ({ page }) => {
    await uploadAndSave(page, { name: "logo.png", mimeType: "image/png", buffer: makePng(160, 120) });
    await chooseMode(page, mode.label);
    await convertButton(page).click();

    await expect(page.getByText(/^Done in \d+\.\d s$/)).toBeVisible({ timeout: 30_000 });
    const result = page.getByRole("img", { name: "Traced SVG result" });
    await expect(result).toBeVisible();
    // The sanitised blob URL actually rendered.
    await expect
      .poll(() => result.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0))
      .toBe(true);
    await expect(page.getByRole("region", { name: "SVG result" })).toContainText("160 × 120 px");

    await expect.poll(async () => (await readStorage(page)).records[0]?.status).toBe("done");
    const stored = await readStorage(page);
    expect(stored.records[0]?.settings?.mode).toBe(mode.stored);
    const svg = await storedSvg(page);
    expect(svg).toMatch(/^<svg[\s>]/);
    expect(svg).toContain("<path");
    expect(svg).toContain('width="160"');
    expect(svg).toContain('height="120"');
    expect(svg).toMatch(/viewBox="0 0 160 120"/);
    expect(svg).not.toMatch(/<image|<script|<foreignObject|base64|href=/i);
  });
}

test("Black & white output contains only black shapes", async ({ page }) => {
  await uploadAndSave(page, { name: "logo.png", mimeType: "image/png", buffer: makePng(160, 120) });
  await chooseMode(page, "Black & white");
  await convertButton(page).click();
  await expect(page.getByText(/^Done in/)).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await readStorage(page)).records[0]?.status).toBe("done");

  const fills = new Set((await storedSvg(page)).match(/fill="[^"]+"/g));
  expect([...fills]).toEqual(['fill="#000"']);
});

test("cancel stops tracing immediately and keeps the page responsive", async ({ page }) => {
  await uploadAndSave(page, { name: "noise.png", mimeType: "image/png", buffer: makeNoisePng(1000, 1000) });
  await chooseMode(page, "Photo");
  await convertButton(page).click();
  await expect(page.getByText("Tracing…")).toBeVisible({ timeout: 15_000 });

  // While tracing: settings and uploads are locked, the main thread is free.
  await expect(page.getByRole("button", { name: "Choose another image" })).toBeDisabled();
  await expect(settings(page).getByRole("radio", { name: "Colour" })).toBeDisabled();
  const longestFrameGap = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let last = performance.now();
        let longest = 0;
        const end = last + 1000;
        const frame = (now: number) => {
          longest = Math.max(longest, now - last);
          last = now;
          if (now < end) requestAnimationFrame(frame);
          else resolve(longest);
        };
        requestAnimationFrame(frame);
      }),
  );
  expect(longestFrameGap).toBeLessThan(200);
  await expect(page.getByText("Tracing…")).toBeVisible();

  const clicked = Date.now();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Conversion cancelled.")).toBeVisible();
  expect(Date.now() - clicked).toBeLessThan(2000);
  await expect(convertButton(page)).toBeEnabled();
  await expect(page.getByRole("button", { name: "Choose another image" })).toBeEnabled();
  await expect.poll(async () => (await readStorage(page)).records[0]?.status).toBe("cancelled");

  // A fresh worker serves the next job.
  await chooseMode(page, "Black & white");
  await convertButton(page).click();
  await expect(page.getByText(/^Done in/)).toBeVisible({ timeout: 30_000 });
});

test("a conversion that runs too long is stopped with a clear message", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await upload(page, { name: "noise.png", mimeType: "image/png", buffer: makeNoisePng(1000, 1000) });
  await expect(page.getByText("noise.png", { exact: true })).toBeVisible();
  await chooseMode(page, "Photo");
  await convertButton(page).click();
  await expect(page.getByText("Tracing…")).toBeVisible({ timeout: 15_000 });

  await page.clock.fastForward(121_000);
  await expect(page.getByRole("region", { name: "Conversion settings" }).getByRole("alert")).toContainText(
    "took longer than 120 seconds and was stopped",
  );
  await expect(convertButton(page)).toBeEnabled();
});

test("the result survives a reload", async ({ page }) => {
  await uploadAndSave(page, { name: "logo.png", mimeType: "image/png", buffer: makePng(80, 60) });
  await convertButton(page).click();
  await expect(page.getByText(/^Done in/)).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await readStorage(page)).records[0]?.status).toBe("done");

  await page.reload();
  await expect(page.getByText("1 recent item saved in this browser")).toBeVisible();
  const stored = await readStorage(page);
  expect(stored.records[0]?.status).toBe("done");
  expect(stored.blobs).toHaveLength(2);
  expect(await storedSvg(page)).toContain("<path");
});
