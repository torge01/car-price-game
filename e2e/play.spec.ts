import { test, expect, type Page } from "@playwright/test";

// A fresh browser context gets a fresh player id, so re-runs don't collide.
test.use({ viewport: { width: 360, height: 740 } });

const SHOTS = process.env.SCREENSHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
};
const noHorizontalScroll = async (page: Page) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
};

test("play five cars, see results, survive a reload", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Araba 1 / 5")).toBeVisible();
  await noHorizontalScroll(page);
  await shot(page, "guess");

  const guesses = ["1400000", "900000", "1000000", "700000", "2500000"];
  for (let i = 0; i < guesses.length; i++) {
    await page.getByRole("textbox").fill(guesses[i]);
    await page.getByRole("button", { name: "Tahmin et" }).click();
    await expect(page.getByText("İlan fiyatı")).toBeVisible();
    await noHorizontalScroll(page);
    if (i === 0) await shot(page, "reveal");
    const last = i === guesses.length - 1;
    await page.getByRole("button", { name: last ? "Sonucu gör" : "Sonraki araba →" }).click();
  }

  await expect(page.getByRole("button", { name: "Sonucu paylaş" })).toBeVisible();
  await noHorizontalScroll(page);
  await shot(page, "results");

  await page.reload();
  await expect(page.getByRole("button", { name: "Sonucu paylaş" })).toBeVisible();
  await noHorizontalScroll(page);
});
