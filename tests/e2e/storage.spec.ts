import { expect, test } from "@playwright/test";

import { putRawRecord, readStorage, upload, uploadAndSave, waitForStorageCheck } from "./fixtures/app";
import { pngFile } from "./fixtures/images";
import { PREFERENCES_KEY, storedPreferences } from "./fixtures/preferences";

test("records and blobs survive a reload", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("0 recent items saved in this browser")).toBeVisible();

  await uploadAndSave(page, pngFile("logo.png"));
  await expect(page.getByText("1 recent item saved in this browser")).toBeVisible();

  await page.reload();
  await expect(page.getByText("1 recent item saved in this browser")).toBeVisible();
  const stored = await readStorage(page);
  expect(stored.records.map((record) => record.name)).toEqual(["logo.png"]);
  expect(stored.blobs).toHaveLength(1);
  expect(stored.blobs[0]?.id).toBe(stored.records[0]?.original?.blobId);
  expect(stored.blobs[0]?.size).toBeGreaterThan(0);
});

test("the recent-items limit deletes the oldest records with their blobs", async ({ page }) => {
  await page.addInitScript(
    ({ key, value }) => localStorage.setItem(key, value),
    { key: PREFERENCES_KEY, value: storedPreferences({ recentItemsLimit: 2 }) },
  );
  await page.goto("/");
  await waitForStorageCheck(page);

  for (const name of ["one.png", "two.png", "three.png"]) {
    await uploadAndSave(page, pngFile(name));
  }
  await expect(page.getByText("2 recent items saved in this browser")).toBeVisible();

  const stored = await readStorage(page);
  expect(stored.records.map((record) => record.name).sort()).toEqual(["three.png", "two.png"]);
  expect(stored.blobs.map((blob) => blob.id).sort()).toEqual(
    stored.records.map((record) => record.original?.blobId).sort(),
  );
});

test("invalid stored records are skipped and reported", async ({ page }) => {
  await page.goto("/");
  await uploadAndSave(page, pngFile("good.png"));
  await putRawRecord(page, { id: "corrupt", name: 42, createdAt: "yesterday" });

  await page.reload();
  await expect(page.getByText("1 recent item saved in this browser")).toBeVisible();
  await expect(page.getByText("1 saved item could not be read and was skipped.")).toBeVisible();
});

test("blocked storage still allows working on images", async ({ page }) => {
  await page.addInitScript(() => {
    const blocked = () => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    };
    Object.defineProperty(window, "indexedDB", { configurable: true, get: blocked });
    Object.defineProperty(window, "localStorage", { configurable: true, get: blocked });
  });
  await page.goto("/");
  await expect(page.getByText("Browser storage is unavailable")).toBeVisible();

  await upload(page, pngFile("private.png"));
  await expect(page.getByText("private.png", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Not saved: browser storage is unavailable. You can still work on this image."),
  ).toBeVisible();
});

test("a full storage quota is reported and nothing is half-saved", async ({ page }) => {
  await page.addInitScript(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (this: IDBObjectStore, ...args: Parameters<typeof add>) {
      if (this.name === "blobs") throw new DOMException("Quota exceeded", "QuotaExceededError");
      return add.apply(this, args);
    };
  });
  await page.goto("/");
  await waitForStorageCheck(page);

  await upload(page, pngFile("big.png"));
  await expect(page.getByText("big.png", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Not saved: browser storage is full. You can still work on this image."),
  ).toBeVisible();
  await expect(page.getByText("0 recent items saved in this browser")).toBeVisible();

  const stored = await readStorage(page);
  expect(stored.records).toEqual([]);
  expect(stored.blobs).toEqual([]);
});
