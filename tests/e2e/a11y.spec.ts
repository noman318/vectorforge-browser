import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { uploadAndSave, waitForStorageCheck } from "./fixtures/app";
import { makeLogoPng } from "./fixtures/images";

/** Serious and critical WCAG 2.1 A/AA problems on the current page. */
async function violations(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations.map(
    (violation) =>
      `${violation.id} (${violation.impact}): ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`,
  );
}

const TEXT_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><text x="5" y="40" font-size="24">Hello</text></svg>';

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await waitForStorageCheck(page);
});

test("the empty converter has no accessibility violations", async ({ page }) => {
  expect(await violations(page)).toEqual([]);
});

test("the converter with a result, editor and downloads has no accessibility violations", async ({ page }) => {
  await uploadAndSave(page, { name: "logo.png", mimeType: "image/png", buffer: makeLogoPng(200, 150) });
  await page.getByRole("switch", { name: /Remove background/ }).check();
  await page.getByRole("button", { name: "Convert to SVG" }).click();
  await expect(page.getByText(/^Done in/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole("list", { name: "Colours used" }).getByRole("button").first().click();
  expect(await violations(page)).toEqual([]);
});

test("an opened SVG file with text has no accessibility violations", async ({ page }) => {
  await uploadAndSave(page, { name: "label.svg", mimeType: "image/svg+xml", buffer: Buffer.from(TEXT_SVG) });
  await expect(page.getByRole("group", { name: "Text 1" })).toBeVisible();
  await page.getByText("Keyboard shortcuts").click();
  await expect(page.getByText("Deselect the selected shape")).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test.describe("guided tour", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the open tour has no accessibility violations", async ({ page }) => {
    await expect(page.getByRole("dialog", { name: "Tour: Upload" })).toBeVisible();
    expect(await violations(page)).toEqual([]);
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByRole("dialog", { name: "Tour: Settings and Convert" })).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });
});

test("the recent conversions page has no accessibility violations", async ({ page }) => {
  await uploadAndSave(page, { name: "label.svg", mimeType: "image/svg+xml", buffer: Buffer.from(TEXT_SVG) });
  await page.getByRole("link", { name: "Recent" }).click();
  await expect(page.getByRole("list", { name: "Saved items" })).toBeVisible();
  expect(await violations(page)).toEqual([]);
  await page.getByRole("button", { name: "Clear all" }).click();
  expect(await violations(page)).toEqual([]);
});
