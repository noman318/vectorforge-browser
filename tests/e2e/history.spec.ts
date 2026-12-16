import { readFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";

import { putLegacySvgRecord, readStorage, uploadAndSave, waitForStorageCheck } from "./fixtures/app";
import { makeLogoPng, pngFile } from "./fixtures/images";

const editPanel = (page: Page) => page.getByRole("region", { name: "Edit SVG" });
const savedItems = (page: Page) => page.getByRole("list", { name: "Saved items" });
const nav = (page: Page, name: "Converter" | "Recent") =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name });

/** Fill colours drawn on a canvas. */
const canvasFills = (page: Page, label: string) =>
  page
    .getByRole("img", { name: label })
    .evaluate((svg) => Array.from(svg.querySelectorAll("[data-vf-id]"), (element) => element.getAttribute("fill")));

const editsSaved = (page: Page) =>
  expect(editPanel(page).getByRole("status", { name: "Edits" })).toHaveText("Edits saved in this browser");

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await waitForStorageCheck(page);
});

test("a saved conversion reopens with its result and edits", async ({ page }) => {
  await uploadAndSave(page, { name: "logo.png", mimeType: "image/png", buffer: makeLogoPng(200, 150) });
  await page.getByRole("button", { name: "Convert to SVG" }).click();
  await expect(page.getByText(/^Done in/)).toBeVisible({ timeout: 30_000 });
  await editPanel(page).getByRole("list", { name: "Colours used" }).getByRole("button").first().click();
  await editPanel(page).getByLabel(/^New colour for/).fill("#00ff00");
  await editsSaved(page);

  // A fresh page knows nothing until the item is opened from the history.
  await page.reload();
  await expect(page.getByRole("img", { name: "Traced SVG result" })).toHaveCount(0);
  await nav(page, "Recent").click();
  await expect(page.getByRole("heading", { name: "Recent conversions" })).toBeVisible();
  const item = savedItems(page).getByRole("listitem");
  await expect(item).toHaveCount(1);
  await expect(item).toContainText("logo.png");
  await expect(item).toContainText("Colour mode · Converted · Edited");

  // Download straight from the list: the edited SVG.
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    item.getByRole("button", { name: "Download SVG of logo.png" }).click(),
  ]);
  expect(file.suggestedFilename()).toBe("logo.svg");
  expect(await readFile(await file.path(), "utf8")).toContain('fill="#00ff00"');

  await item.getByRole("button", { name: "Open logo.png" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(nav(page, "Converter")).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "Traced SVG result" })).toBeVisible();
  expect(await canvasFills(page, "Traced SVG result")).toContain("#00ff00");
  await expect(editPanel(page).getByRole("button", { name: "Undo" })).toBeDisabled();
  await expect(page.getByText("Converting again makes a new result")).toBeVisible();
  // The settings of the saved conversion are back.
  await expect(
    page.getByRole("region", { name: "Conversion settings" }).getByRole("radio", { name: "Colour" }),
  ).toBeChecked();

  // Further edits go into the same record.
  await editPanel(page).getByRole("radio", { name: "Colour" }).check();
  await editsSaved(page);
  const stored = await readStorage(page);
  expect(stored.records).toHaveLength(1);
  const editedId = stored.records[0]?.edited?.blobId;
  expect(stored.blobs.find((blob) => blob.id === editedId)?.text).toContain('id="vf-background"');
});

test("an opened SVG file reopens with its text edits", async ({ page }) => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><text x="5" y="40" font-size="24">Hello</text></svg>';
  await uploadAndSave(page, { name: "label.svg", mimeType: "image/svg+xml", buffer: Buffer.from(svg) });
  await editPanel(page).getByRole("group", { name: "Text 1" }).getByLabel("Text").fill("Goodbye");
  await editsSaved(page);

  await page.reload();
  await nav(page, "Recent").click();
  const item = savedItems(page).getByRole("listitem");
  await expect(item).toContainText("SVG file · Not converted yet · Edited");
  await item.getByRole("button", { name: "Open label.svg" }).click();
  await expect(page.getByRole("img", { name: "Edited SVG" }).locator("text")).toHaveText("Goodbye");
  await expect(editPanel(page).getByRole("group", { name: "Text 1" }).getByLabel("Text")).toHaveValue("Goodbye");
});

test("delete removes one item; clear all removes every record and blob", async ({ page }) => {
  for (const name of ["one.png", "two.png"]) await uploadAndSave(page, pngFile(name));
  await uploadAndSave(page, { name: "three.png", mimeType: "image/png", buffer: makeLogoPng(80, 60) });
  await page.getByRole("button", { name: "Convert to SVG" }).click();
  await expect(page.getByText(/^Done in/)).toBeVisible({ timeout: 30_000 });
  await editPanel(page).getByRole("radio", { name: "Colour" }).check();
  await editsSaved(page);
  // Original, result and edits for three.png; an original each for the others.
  expect((await readStorage(page)).blobs).toHaveLength(5);

  await nav(page, "Recent").click();
  await expect(savedItems(page).getByRole("listitem")).toHaveCount(3);
  await expect(page.getByText(/3 recent items saved in this browser · .* used of /)).toBeVisible();

  await savedItems(page).getByRole("button", { name: "Delete one.png" }).click();
  await expect(savedItems(page).getByRole("listitem")).toHaveCount(2);
  let stored = await readStorage(page);
  expect(stored.records.map((record) => record.name).sort()).toEqual(["three.png", "two.png"]);
  expect(stored.blobs).toHaveLength(4);

  await page.getByRole("button", { name: "Clear all" }).click();
  const confirm = page.getByRole("group", { name: "Confirm clear all" });
  await expect(confirm).toContainText("Delete all 2 items and their images from this browser?");
  await confirm.getByRole("button", { name: "Delete all" }).click();
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();
  stored = await readStorage(page);
  expect(stored.records).toEqual([]);
  expect(stored.blobs).toEqual([]);

  // The image that was open is still there, but no longer saved.
  await nav(page, "Converter").click();
  await expect(page.getByText("three.png", { exact: true })).toBeVisible();
  await expect(page.getByText("Removed from this browser's saved items.", { exact: false })).toBeVisible();
});

test("lowering the recent-items limit deletes the oldest items now", async ({ page }) => {
  for (const name of ["a.png", "b.png", "c.png", "d.png"]) await uploadAndSave(page, pngFile(name));
  await nav(page, "Recent").click();
  await expect(savedItems(page).getByRole("listitem")).toHaveCount(4);

  await page.getByLabel("Keep the last").selectOption("3");
  await expect(savedItems(page).getByRole("listitem")).toHaveCount(3);
  const stored = await readStorage(page);
  expect(stored.records.map((record) => record.name).sort()).toEqual(["b.png", "c.png", "d.png"]);
  expect(stored.blobs).toHaveLength(3);
  expect(await page.evaluate(() => localStorage.getItem("vectorforge-browser:preferences"))).toContain(
    '"recentItemsLimit":3',
  );
});

test("items saved by earlier versions (Blob entries) still open", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "WebKit cannot store Blobs in IndexedDB in Playwright's private contexts");
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><text x="5" y="30">Legacy</text></svg>';
  const now = Date.now();
  await putLegacySvgRecord(
    page,
    {
      id: "legacy",
      name: "legacy.svg",
      createdAt: now,
      updatedAt: now,
      status: "uploaded",
      original: {
        blobId: "legacy-blob",
        format: "svg",
        mimeType: "image/svg+xml",
        width: 100,
        height: 50,
        bytes: svg.length,
        originalBytes: svg.length,
      },
    },
    "legacy-blob",
    svg,
  );
  await nav(page, "Recent").click();
  await savedItems(page).getByRole("button", { name: "Open legacy.svg" }).click();
  await expect(page.getByRole("img", { name: "Edited SVG" }).locator("text")).toHaveText("Legacy");
});
