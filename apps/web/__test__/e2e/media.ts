import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";

export async function serveMedia(page: Page) {
  await page.route("**/media-preview/**", async (route) => {
    const name = new URL(route.request().url()).pathname.split("/").at(-1);
    const media = [
      { name: "video.mp4", type: "video/mp4" },
      { name: "audio.mp3", type: "audio/mpeg" },
      { name: "cover.svg", type: "image/svg+xml" },
    ].find((item) => item.name === name);
    if (!media) {
      await route.abort();
      return;
    }
    await route.fulfill({
      contentType: media.type,
      body: await readFile(new URL(`../fixtures/media/${media.name}`, import.meta.url)),
    });
  });
  await page.route(/^https:\/\/moment\./u, async (route) => {
    if (route.request().url() === "https://moment.kawa.ee/api/photos/bridge")
      return route.fulfill({
        json: {
          photo: {
            title: "Pulteney Bridge",
            description: "雨停之后的桥",
            width: 5712,
            height: 4284,
            geo: { lat: 51.38, lng: -2.36 },
            thumbnailUrl: "/api/photos/bridge/thumb?v=1",
          },
          facts: {
            place: "Bath",
            position: "51.38000° N, 2.36000° W",
            time: "June 17, 2026 at 10:20:00 AM",
            zone: "Wednesday · UTC+1",
            camera: "Apple iPhone 17",
            lens: null,
            settings: [{ label: "Shutter", value: "1/200 s" }],
            frame: "24.5 MP · 4:3",
          },
        },
      });
    return route.fulfill({
      contentType: "image/svg+xml",
      body: await readFile(new URL("../fixtures/media/cover.svg", import.meta.url)),
    });
  });
}
