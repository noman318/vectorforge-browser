import { expect, test, type Page } from "@playwright/test";

import { uploadAndSave, waitForStorageCheck } from "./fixtures/app";
import { PREFERENCES_KEY, TOUR_SEEN } from "./fixtures/preferences";

const TEXT_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><rect width="200" height="60" fill="#236b5b"/><text x="5" y="40" font-size="24" fill="#ffffff">Hello</text></svg>';

const NO_STATE = { cookies: [], origins: [] };

const tour = (page: Page) => page.getByRole("dialog");

/** Asserts the tour outlines exactly one section, named `name`. */
async function expectHighlighted(page: Page, name: string): Promise<void> {
  await expect(page.locator("[data-tour-active]")).toHaveCount(1);
  await expect(page.locator("[data-tour-active]")).toHaveAccessibleName(name);
}

async function tourSeenStored(page: Page): Promise<boolean> {
  const stored = await page.evaluate((key) => localStorage.getItem(key), PREFERENCES_KEY);
  return stored !== null && (JSON.parse(stored) as { state: { tourSeen?: boolean } }).state.tourSeen === true;
}

test.describe("first visit", () => {
  test.use({ storageState: NO_STATE });

  test("shows the tour, which is keyboard operable and does not return after Skip", async ({ page }) => {
    await page.goto("/");
    await expect(tour(page)).toHaveAccessibleName("Tour: Upload");
    await expect(tour(page).getByText("Step 1 of 4")).toBeVisible();
    await expectHighlighted(page, "Upload");
    await expect(tour(page).getByRole("button", { name: "Next" })).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(tour(page)).toHaveAccessibleName("Tour: Settings and Convert");
    await expect(tour(page).getByText("Step 2 of 4")).toBeVisible();
    // No image yet: the step describes the settings instead of pointing at them.
    await expect(tour(page).getByText(/Once an image is added/)).toBeVisible();
    await expect(page.locator("[data-tour-active]")).toHaveCount(0);

    await page.keyboard.press("Shift+Tab");
    await expect(tour(page).getByRole("button", { name: "Back" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(tour(page)).toHaveAccessibleName("Tour: Upload");
    // Back is gone on the first step; focus stays in the dialog.
    await expect(tour(page).getByRole("button", { name: "Next" })).toBeFocused();

    await page.keyboard.press("Shift+Tab");
    await expect(tour(page).getByRole("button", { name: "Skip tour" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(tour(page)).toBeHidden();
    await expect(page.locator("[data-tour-active]")).toHaveCount(0);
    expect(await tourSeenStored(page)).toBe(true);

    await page.reload();
    await waitForStorageCheck(page);
    await expect(tour(page)).toBeHidden();
  });

  test("Esc ends the tour for good", async ({ page }) => {
    await page.goto("/");
    await expect(tour(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tour(page)).toBeHidden();
    expect(await tourSeenStored(page)).toBe(true);

    await page.reload();
    await waitForStorageCheck(page);
    await expect(page.getByRole("button", { name: "Choose image" })).toBeEnabled();
    await expect(tour(page)).toBeHidden();
  });

  test("finishing the last step marks the tour as seen", async ({ page }) => {
    await page.goto("/");
    const next = tour(page).getByRole("button", { name: "Next" });
    await next.click();
    await next.click();
    await expect(tour(page)).toHaveAccessibleName("Tour: Edit");
    await next.click();
    await expect(tour(page)).toHaveAccessibleName("Tour: Download and Recent");
    // Nothing to download yet: the step points at Recent in the header.
    await expectHighlighted(page, "Recent");
    await tour(page).getByRole("button", { name: "Done" }).click();
    await expect(tour(page)).toBeHidden();
    expect(await tourSeenStored(page)).toBe(true);

    await page.reload();
    await waitForStorageCheck(page);
    await expect(tour(page)).toBeHidden();
  });

  test("preferences saved before the tour existed still show it once", async ({ page }) => {
    await page.addInitScript((key) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem(
        key,
        JSON.stringify({ state: { defaultMode: "blackWhite", pngScale: 2, recentItemsLimit: 5 }, version: 1 }),
      );
    }, PREFERENCES_KEY);
    await page.goto("/");
    await expect(tour(page)).toBeVisible();
    await tour(page).getByRole("button", { name: "Skip tour" }).click();
    await expect(tour(page)).toBeHidden();
    // The older preferences are kept, not reset.
    const stored = await page.evaluate((key) => localStorage.getItem(key), PREFERENCES_KEY);
    expect(stored).toContain('"recentItemsLimit":5');
    expect(await tourSeenStored(page)).toBe(true);
  });

  test("does not start by itself when its choice cannot be remembered", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get: () => {
          throw new DOMException("The operation is insecure.", "SecurityError");
        },
      });
    });
    await page.goto("/");
    await waitForStorageCheck(page);
    await expect(page.getByRole("button", { name: "Choose image" })).toBeVisible();
    await expect(tour(page)).toBeHidden();
    // It can still be opened by hand.
    await page.getByRole("button", { name: "Tour" }).click();
    await expect(tour(page)).toHaveAccessibleName("Tour: Upload");
  });

  test("fits a phone screen without hiding the section it points at", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(tour(page)).toBeVisible();
    for (let step = 1; step <= 4; step++) {
      await expect(tour(page).getByText(`Step ${step} of 4`)).toBeVisible();
      const box = await tour(page).boundingBox();
      if (!box) throw new Error("The tour has no box");
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(844);

      const highlighted = page.locator("[data-tour-active]");
      if ((await highlighted.count()) > 0) {
        await expect(highlighted).toBeInViewport();
        const target = await highlighted.boundingBox();
        if (!target) throw new Error("The highlighted section has no box");
        // Part of the section stays outside the dialog.
        const covered = target.y >= box.y && target.y + target.height <= box.y + box.height;
        expect(covered).toBe(false);
      }
      if (step < 4) await tour(page).getByRole("button", { name: "Next" }).click();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});

test.describe("replay", () => {
  test.use({ storageState: TOUR_SEEN });

  test("the header's Tour button replays it and focus returns to the button", async ({ page }) => {
    await page.goto("/");
    await waitForStorageCheck(page);
    await expect(tour(page)).toBeHidden();
    const button = page.getByRole("button", { name: "Tour" });
    await button.click();
    await expect(tour(page)).toHaveAccessibleName("Tour: Upload");
    await page.keyboard.press("Escape");
    await expect(tour(page)).toBeHidden();
    await expect(button).toBeFocused();
  });

  test("the Tour button on the Recent page opens it on the converter", async ({ page }) => {
    await page.goto("/history");
    await page.getByRole("button", { name: "Tour" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(tour(page)).toHaveAccessibleName("Tour: Upload");
    await expectHighlighted(page, "Upload");
  });

  test("points at the editor and downloads once a document is open", async ({ page }) => {
    await page.goto("/");
    await waitForStorageCheck(page);
    await uploadAndSave(page, { name: "label.svg", mimeType: "image/svg+xml", buffer: Buffer.from(TEXT_SVG) });
    await expect(page.getByRole("region", { name: "Edit SVG" })).toBeVisible();

    await page.getByRole("button", { name: "Tour" }).click();
    const next = tour(page).getByRole("button", { name: "Next" });
    await next.click();
    // SVG files are never traced, so there are no settings to point at.
    await expect(tour(page).getByText(/SVG files skip this step/)).toBeVisible();
    await next.click();
    await expectHighlighted(page, "Edit SVG");
    await next.click();
    await expectHighlighted(page, "Download");
    await expect(tour(page).getByText(/as PNG at 1×, 2× or 4×/)).toBeVisible();
    await tour(page).getByRole("button", { name: "Done" }).click();
    await expect(tour(page)).toBeHidden();
    await expect(page.locator("[data-tour-active]")).toHaveCount(0);
  });
});
