import { expect, test, type Page } from "@playwright/test";

import { readStorage, upload, uploadAndSave, waitForStorageCheck } from "./fixtures/app";
import { makeBmp, makeBrokenPng, makeCanvasImage, makePng, pngFile } from "./fixtures/images";

/** The upload error (Next.js also renders an empty route-announcer alert). */
const uploadAlert = (page: Page) => page.getByRole("region", { name: "Upload" }).getByRole("alert");

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await waitForStorageCheck(page);
});

test("detects the format from the file bytes, not the name or type", async ({ page }) => {
  await uploadAndSave(page, { name: "photo.jpg", mimeType: "image/jpeg", buffer: makePng(40, 30) });

  const details = page.locator("dl");
  await expect(details).toContainText("PNG");
  await expect(details).toContainText("40 × 30 px");
  await expect(page.getByRole("img", { name: "Uploaded image photo.jpg" })).toBeVisible();
});

test("accepts BMP, JPEG and WebP images", async ({ page }) => {
  await uploadAndSave(page, { name: "scan.bmp", mimeType: "image/bmp", buffer: makeBmp(12, 7) });
  await expect(page.locator("dl")).toContainText("BMP");
  await expect(page.locator("dl")).toContainText("12 × 7 px");

  const jpeg = await makeCanvasImage(page, "image/jpeg", 64, 48);
  await uploadAndSave(page, { name: "photo.jpeg", mimeType: "image/jpeg", buffer: jpeg });
  await expect(page.locator("dl")).toContainText("JPEG");
  await expect(page.locator("dl")).toContainText("64 × 48 px");

  const webp = await makeCanvasImage(page, "image/webp", 20, 10);
  await uploadAndSave(page, { name: "art.webp", mimeType: "image/webp", buffer: webp });
  await expect(page.locator("dl")).toContainText("WebP");
  await expect(page.locator("dl")).toContainText("20 × 10 px");
});

const rejections = [
  {
    title: "unsupported formats",
    file: { name: "anim.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a\x01\x00\x01\x00", "latin1") },
    message: "This file type is not supported. Upload a PNG, JPEG, WebP, BMP or SVG file.",
  },
  {
    title: "SVG files with entity declarations",
    file: {
      name: "laughs.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY lol "lol">]><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><text>&lol;</text></svg>',
      ),
    },
    message: "SVG files with entity declarations are not supported.",
  },
  {
    title: "SVG files without a size",
    file: {
      name: "sizeless.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="5" height="5"/></svg>'),
    },
    message: "This SVG has no size the editor can use.",
  },
  {
    title: "malformed SVG files",
    file: {
      name: "broken.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect></svg>'),
    },
    message: "This SVG file is damaged and cannot be read.",
  },
  {
    title: "empty files",
    file: { name: "empty.png", mimeType: "image/png", buffer: Buffer.alloc(0) },
    message: "This file is empty.",
  },
  {
    title: "files over 25 MB",
    file: {
      name: "huge.png",
      mimeType: "image/png",
      buffer: Buffer.concat([makePng(2, 2), Buffer.alloc(25 * 1024 * 1024)]),
    },
    message: "This file is larger than 25 MB.",
  },
  {
    title: "images over 10,000 px before decoding them",
    file: { name: "bomb.png", mimeType: "image/png", buffer: makeBrokenPng(20_000, 20) },
    message: "This image is 20,000 × 20 px. The maximum is 10,000 × 10,000 px.",
  },
  {
    title: "corrupt images",
    file: { name: "broken.png", mimeType: "image/png", buffer: makeBrokenPng(10, 10) },
    message: "This image is damaged and cannot be read.",
  },
];

for (const { title, file, message } of rejections) {
  test(`rejects ${title}`, async ({ page }) => {
    await upload(page, file);
    await expect(uploadAlert(page)).toContainText(message);
    await expect(page.getByRole("button", { name: "Choose image" })).toBeEnabled();
  });
}

test("a rejected upload keeps the current image", async ({ page }) => {
  await uploadAndSave(page, pngFile("keep.png"));
  await upload(page, { name: "broken.png", mimeType: "image/png", buffer: makeBrokenPng(10, 10) });
  await expect(uploadAlert(page)).toContainText("damaged");
  await expect(page.getByText("keep.png", { exact: true })).toBeVisible();
});

test("stores re-encoded pixels without metadata or appended data", async ({ page }) => {
  const marker = "HIDDEN-PAYLOAD-7f3a";
  const buffer = makePng(32, 32, { textChunk: marker, trailingBytes: marker });
  expect(buffer.toString("latin1")).toContain(marker);

  await uploadAndSave(page, { name: "tagged.png", mimeType: "image/png", buffer });

  const stored = await readStorage(page, marker);
  expect(stored.blobs).toHaveLength(1);
  expect(stored.blobs[0]?.type).toBe("image/png");
  expect(stored.blobs[0]?.size).toBeGreaterThan(0);
  expect(stored.blobs[0]?.containsMarker).toBe(false);
});
