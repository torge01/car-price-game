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
  await expect(page.getByRole("link", { name: "Günün Arabalarını Gör" })).toBeVisible();
  await noHorizontalScroll(page);
  await shot(page, "start");
  await page.getByRole("link", { name: "Günün Arabalarını Gör" }).click();
  await expect(page).toHaveURL(/\/oyna$/);
  await expect(page.getByText("Araba 1 / 5")).toBeVisible();
  await noHorizontalScroll(page);
  await shot(page, "guess");

  const guesses = ["1400000", "900000", "1000000", "700000", "2500000"];
  for (let i = 0; i < guesses.length; i++) {
    await page.getByRole("textbox").fill(guesses[i]);
    await page.getByRole("button", { name: "Kaça Gider" }).click();
    await expect(page.getByText("İlan fiyatı", { exact: true })).toBeVisible();
    await noHorizontalScroll(page);
    if (i === 0) await shot(page, "reveal");
    const last = i === guesses.length - 1;
    await page.getByRole("button", { name: last ? "Karneni görüntüle" : "Sonraki araba →" }).click();
  }

  await expect(page.getByRole("button", { name: "Eğlenceyi Çoğalt" })).toBeVisible();
  await noHorizontalScroll(page);
  await shot(page, "results");

  await page.reload();
  await expect(page.getByRole("button", { name: "Eğlenceyi Çoğalt" })).toBeVisible();
  await noHorizontalScroll(page);

  await page.getByRole("link", { name: "Ana sayfa" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "Günlük Karnen" })).toBeVisible();
  await noHorizontalScroll(page);
  await shot(page, "start-finished");

  await page.reload();
  await expect(page.getByRole("link", { name: "Günlük Karnen" })).toBeVisible();
});

test.describe("desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("desktop: photo and details side by side", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Günün Arabalarını Gör" })).toBeVisible();
    await shot(page, "start-desktop");
    await page.getByRole("link", { name: "Günün Arabalarını Gör" }).click();
    await expect(page.getByText("Araba 1 / 5")).toBeVisible();
    await shot(page, "guess-desktop");

    const gallery = (await page.locator("article > :first-child").boundingBox())!;
    const table = (await page.locator("table").boundingBox())!;
    expect(gallery.x + gallery.width).toBeLessThanOrEqual(table.x);
    expect(Math.abs(gallery.y - table.y)).toBeLessThan(100);

    const fits = await page.evaluate(() => document.documentElement.scrollHeight <= document.documentElement.clientHeight + 1);
    expect(fits).toBe(true);
    await expect(page.getByRole("textbox")).toBeInViewport();
  });
});
