import { expect, type Page } from "@playwright/test";

import type { UploadFile } from "./images";

export async function upload(page: Page, file: UploadFile): Promise<void> {
  await page.getByLabel("Image file").setInputFiles(file);
}

/** Uploads a file and waits until the app reports it saved. */
export async function uploadAndSave(page: Page, file: UploadFile): Promise<void> {
  await upload(page, file);
  // Name first: once the new image shows, the save status belongs to it.
  await expect(page.getByRole("region", { name: "Original" }).getByText(file.name, { exact: true })).toBeVisible();
  await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
}

export interface StoredContents {
  records: {
    id: string;
    name: string;
    status: string;
    original?: { blobId?: string };
    result?: { blobId?: string; width?: number; height?: number };
    edited?: { blobId?: string; bytes?: number };
    settings?: { mode?: string };
  }[];
  blobs: { id: string; size: number; type: string; containsMarker: boolean; text?: string }[];
}

/**
 * Reads the app's IndexedDB directly. Call only after the app has opened the
 * database (otherwise this would create an empty one without stores).
 */
export function readStorage(page: Page, marker = ""): Promise<StoredContents> {
  return page.evaluate(async (marker) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("vectorforge-browser");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const getAll = (store: string) =>
      new Promise<unknown[]>((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const records = (await getAll("conversions")) as StoredContents["records"];
    const blobEntries = (await getAll("blobs")) as { id: string; bytes: ArrayBuffer; type: string }[];
    db.close();

    const blobs = await Promise.all(
      blobEntries.map(async ({ id, bytes: buffer, type }) => {
        const blob = new Blob([buffer], { type });
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let text = "";
        for (const byte of bytes) text += String.fromCharCode(byte);
        return {
          id,
          size: blob.size,
          type: blob.type,
          containsMarker: marker !== "" && text.includes(marker),
          // SVG results are text; return them for inspection.
          text: blob.type === "image/svg+xml" ? text : undefined,
        };
      }),
    );
    return { records, blobs };
  }, marker);
}

/**
 * Writes a record and an SVG blob in the format used before Phase 6
 * (`{ id, blob: Blob }`), as older versions of the app left them.
 */
export function putLegacySvgRecord(page: Page, record: unknown, blobId: string, svg: string): Promise<void> {
  return page.evaluate(
    async ({ record, blobId, svg }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("vectorforge-browser");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(["conversions", "blobs"], "readwrite");
        tx.objectStore("blobs").put({ id: blobId, blob: new Blob([svg], { type: "image/svg+xml" }) });
        tx.objectStore("conversions").put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    },
    { record, blobId, svg },
  );
}

/** Writes a raw (possibly invalid) record into the conversions store. */
export function putRawRecord(page: Page, record: unknown): Promise<void> {
  return page.evaluate(async (record) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("vectorforge-browser");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("conversions", "readwrite");
      tx.objectStore("conversions").put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, record);
}

/**
 * Alpha of every pixel of the editor canvas named `label` (an inline SVG),
 * drawn at `width`×`height` without the selection outline. Row by row.
 */
export function canvasAlpha(page: Page, label: string, width: number, height: number): Promise<number[]> {
  return page.evaluate(
    async ({ label, width, height }) => {
      const svg = document.querySelector(`svg[aria-label="${label}"]`);
      if (!svg) throw new Error(`No canvas "${label}"`);
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.querySelector("[data-vf-overlay]")?.remove();
      clone.removeAttribute("style");
      clone.setAttribute("width", String(width));
      clone.setAttribute("height", String(height));
      const url = URL.createObjectURL(
        new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }),
      );
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("No 2D context");
      context.drawImage(image, 0, 0, width, height);
      URL.revokeObjectURL(url);
      const data = context.getImageData(0, 0, width, height).data;
      const alpha: number[] = [];
      for (let offset = 3; offset < data.length; offset += 4) alpha.push(data[offset] ?? 0);
      return alpha;
    },
    { label, width, height },
  );
}

/**
 * Share of pixels (0–1) that differ between a downloaded image (`bytes`, of
 * type `mimeType`) and the editor canvas named `label`, both drawn at
 * `width`×`height`. A pixel differs when any channel is off by more than 32
 * (anti-aliasing may differ slightly between the two renderings).
 */
export function differenceFromCanvas(
  page: Page,
  label: string,
  file: { bytes: Buffer; mimeType: string },
  width: number,
  height: number,
): Promise<number> {
  return page.evaluate(
    async ({ label, base64, mimeType, width, height }) => {
      const draw = async (blob: Blob) => {
        const url = URL.createObjectURL(blob);
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("No 2D context");
        context.drawImage(image, 0, 0, width, height);
        URL.revokeObjectURL(url);
        return context.getImageData(0, 0, width, height).data;
      };
      const svg = document.querySelector(`svg[aria-label="${label}"]`);
      if (!svg) throw new Error(`No canvas "${label}"`);
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.querySelector("[data-vf-overlay]")?.remove();
      clone.removeAttribute("style");
      clone.setAttribute("width", String(width));
      clone.setAttribute("height", String(height));
      const expected = await draw(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }));
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const actual = await draw(new Blob([bytes], { type: mimeType }));
      let different = 0;
      for (let offset = 0; offset < actual.length; offset += 4) {
        for (let channel = 0; channel < 4; channel++) {
          if (Math.abs((actual[offset + channel] ?? 0) - (expected[offset + channel] ?? 0)) > 32) {
            different++;
            break;
          }
        }
      }
      return different / (width * height);
    },
    { label, base64: file.bytes.toString("base64"), mimeType: file.mimeType, width, height },
  );
}

/** Width and height from a PNG's IHDR chunk. */
export function pngDimensions(bytes: Buffer): { width: number; height: number } {
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** Waits until the storage status line has finished checking. */
export async function waitForStorageCheck(page: Page): Promise<void> {
  await expect(page.getByText("Checking browser storage…")).toHaveCount(0);
}
