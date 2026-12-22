import { expect, test } from "@playwright/test";
import { serveMedia } from "./media";

const WARMUPS = 3;
const SAMPLES = 15;

for (const { name, from, link, content } of [
  {
    name: "list",
    from: "/explore",
    link: 'main a[href="/"]',
    content: "main .article-list",
  },
  {
    name: "article",
    from: "/",
    link: 'main a[href="/articles/11111111-1111-4111-8111-111111111111"]',
    content: ".markdown-body",
  },
]) {
  for (const intent of ["click", "hover"]) {
    test(`${name} ${intent}`, async ({ page }) => {
      await serveMedia(page);
      const durations: number[] = [];
      for (let index = 0; index < WARMUPS + SAMPLES; index++) {
        await page.goto(from);
        const target = page.locator(link).first();
        if (intent === "hover") {
          await target.hover();
          await page.waitForTimeout(300);
        }
        const start = performance.now();
        await target.click();
        await page.locator(content).waitFor();
        durations.push(performance.now() - start);
      }
      const slowerHalf = durations
        .slice(WARMUPS)
        .sort((a, b) => a - b)
        .slice(Math.floor(SAMPLES / 2));
      const median = Math.min(...slowerHalf);
      console.log(`${name} ${intent}: ${median.toFixed(0)} ms`);
      expect(median).toBeLessThan(200);
    });
  }
}
