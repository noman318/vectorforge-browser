import { expect, test } from "@playwright/test";

test("static build loads with the security policy and no errors", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));

  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("connect-src 'self'");
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);

  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Converter" })).toHaveAttribute("aria-current", "page");
  // React hydrated under the policy (inline Next.js scripts were allowed).
  await page.waitForLoadState("networkidle");
  expect(problems).toEqual([]);
});

test("unknown paths show the not-found page", async ({ page }) => {
  await page.goto("/does-not-exist");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await page.getByRole("link", { name: "Back to the converter" }).click();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Converter" })).toHaveAttribute("aria-current", "page");
});

test("makes no requests to other origins", async ({ page, baseURL }) => {
  const origin = new URL(baseURL ?? "").origin;
  const external: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http") && url.origin !== origin) external.push(request.url());
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(external).toEqual([]);
});
