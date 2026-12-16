import { readFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";

import { differenceFromCanvas, pngDimensions, uploadAndSave, waitForStorageCheck } from "./fixtures/app";
import { makeLogoPng } from "./fixtures/images";

const downloads = (page: Page) => page.getByRole("region", { name: "Download" });
const editPanel = (page: Page) => page.getByRole("region", { name: "Edit SVG" });

/** Clicks `name` in the download panel and returns the saved file. */
async function download(page: Page, name: string): Promise<{ fileName: string; bytes: Buffer }> {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    downloads(page).getByRole("button", { name }).click(),
  ]);
  const path = await file.path();
  return { fileName: file.suggestedFilename(), bytes: await readFile(path) };
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await waitForStorageCheck(page);
});

test("SVG and PNG downloads match the edited canvas", async ({ page }) => {
  await uploadAndSave(page, { name: "logo.png", mimeType: "image/png", buffer: makeLogoPng(200, 150) });
  await page.getByRole("button", { name: "Convert to SVG" }).click();
  await expect(page.getByText(/^Done in/)).toBeVisible({ timeout: 30_000 });

  // Edit first: downloads carry the edits.
  await editPanel(page).getByRole("list", { name: "Colours used" }).getByRole("button").first().click();
  await editPanel(page).getByLabel(/^New colour for/).fill("#00ff00");
  await editPanel(page).getByRole("radio", { name: "Colour" }).check();
  await editPanel(page).getByLabel("Background colour").fill("#112233");

  const svg = await download(page, "Download SVG");
  expect(svg.fileName).toBe("logo.svg");
  const text = svg.bytes.toString("utf8");
  expect(text).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  expect(text).toContain('fill="#00ff00"');
  expect(text).toContain('fill="#112233"');
  expect(
    await differenceFromCanvas(page, "Traced SVG result", { bytes: svg.bytes, mimeType: "image/svg+xml" }, 200, 150),
  ).toBeLessThan(0.01);

  await downloads(page).getByText("2×", { exact: true }).click();
  await expect(downloads(page)).toContainText("400 × 300 px");
  const png = await download(page, "Download PNG");
  expect(png.fileName).toBe("logo@2x.png");
  expect(pngDimensions(png.bytes)).toEqual({ width: 400, height: 300 });
  expect(
    await differenceFromCanvas(page, "Traced SVG result", { bytes: png.bytes, mimeType: "image/png" }, 400, 300),
  ).toBeLessThan(0.01);

  // The PNG size is remembered as a preference.
  await page.reload();
  expect(await page.evaluate(() => localStorage.getItem("vectorforge-browser:preferences"))).toContain('"pngScale":2');
});

test("PNG downloads keep the longest edge at 4096 px; SVG files download under their own name", async ({ page }) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="3000" height="1000" viewBox="0 0 300 100">
    <rect width="300" height="100" fill="#ffcc00"/><circle cx="150" cy="50" r="40" fill="#3355ff"/>
    <text x="10" y="90" font-size="20" font-family="Arial, Helvetica, sans-serif" fill="#222222">Wide</text></svg>`;
  await uploadAndSave(page, { name: "banner.svg", mimeType: "image/svg+xml", buffer: Buffer.from(svg) });
  await expect(page.getByRole("img", { name: "Edited SVG" })).toBeVisible();

  await downloads(page).getByText("4×", { exact: true }).click();
  await expect(downloads(page)).toContainText("4,096 × 1,365 px (limited to 4,096 px)");
  const png = await download(page, "Download PNG");
  expect(png.fileName).toBe("banner@4x.png");
  expect(pngDimensions(png.bytes)).toEqual({ width: 4096, height: 1365 });
  expect(
    await differenceFromCanvas(page, "Edited SVG", { bytes: png.bytes, mimeType: "image/png" }, 600, 200),
  ).toBeLessThan(0.02);

  const file = await download(page, "Download SVG");
  expect(file.fileName).toBe("banner.svg");
  expect(file.bytes.toString("utf8")).toContain(">Wide</text>");
});
