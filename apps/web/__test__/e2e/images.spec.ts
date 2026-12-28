import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { serveMedia } from "./media";

test("one viewer for every image of an article", async ({ context, page }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await serveMedia(page);
  await page.goto("/articles/22222222-2222-4222-8222-222222222222?lang=zh");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "查看大图" }).first().click();
  const viewer = page.getByRole("dialog", { name: "查看大图" });
  await expect(viewer.getByRole("img", { name: "湖面" })).toBeVisible();
  await expect(viewer.getByText("清晨的湖面")).toBeVisible();
  await expect(viewer.getByText("1 / 3")).toBeVisible();
  await expect(page).toHaveURL(/\?lang=zh&photo=1$/u);

  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(viewer.getByRole("img", { name: "街道" })).toBeVisible();
  await expect(page).toHaveURL(/photo=3$/u);
  await expect(viewer.getByRole("img", { name: "街道" })).toBeInViewport({ ratio: 1 });
  await viewer.getByRole("button", { name: "查看大图 2" }).click();
  await expect(viewer.getByRole("img", { name: "桥" })).toBeVisible();
  for (const text of ["雨停之后的桥", "June 17, 2026 at 10:20:00 AM", "1/200 s", "Contrast"])
    await expect(viewer.getByText(text)).toBeVisible();
  await expect(viewer.getByRole("link", { name: "Open in Google Maps" })).toBeVisible();
  expect((await new AxeBuilder({ page }).include(".image-viewer").analyze()).violations).toEqual(
    [],
  );

  await viewer.getByRole("button", { name: "复制链接" }).click();
  await expect(viewer.getByRole("button", { name: "链接已复制" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/photo=2$/u);

  await viewer.getByRole("button", { name: "关闭图片" }).dblclick();
  await expect(viewer).toHaveCount(0);
  await expect(page).toHaveURL(/22222222-2222-4222-8222-222222222222\?lang=zh$/u);
});

test("photo details shown again after reopening the viewer", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes("phone"), "Phones keep the details below the photo");
  await serveMedia(page);
  await page.goto("/articles/22222222-2222-4222-8222-222222222222?lang=zh");
  await page.waitForLoadState("networkidle");
  const image = page.getByRole("button", { name: "查看大图" }).first();
  const details = page.getByRole("button", { name: "图片信息" });
  await image.click();
  await details.click();
  await expect(details).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Escape");
  await expect(details).toHaveCount(0);
  await image.click();
  await expect(details).toHaveAttribute("aria-pressed", "true");
});
