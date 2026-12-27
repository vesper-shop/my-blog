import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:8787";

export default defineConfig({
  testDir: "apps/web/__test__/e2e",
  outputDir: "test-results",
  reporter: "list",
  retries: 0,
  timeout: 30_000,
  workers: 1,
  use: {
    baseURL,
    locale: "zh-CN",
    channel: "chrome",
    serviceWorkers: "allow",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "fixtures", testMatch: /fixtures\.setup\.ts/u },
    {
      name: "desktop-light",
      dependencies: ["fixtures"],
      testMatch: /(?:publication|dialect|document-embeds|images)\.spec\.ts/u,
      use: {
        extraHTTPHeaders: { "cf-connecting-ip": "192.0.2.1" },
        colorScheme: "light",
        viewport: { width: 1440, height: 1000 },
      },
    },
    {
      name: "desktop-dark",
      dependencies: ["fixtures"],
      testMatch: /(?:publication|dialect|document-embeds|images)\.spec\.ts/u,
      use: {
        extraHTTPHeaders: { "cf-connecting-ip": "192.0.2.2" },
        colorScheme: "dark",
        viewport: { width: 1440, height: 1000 },
      },
    },
    {
      name: "phone-light",
      dependencies: ["fixtures"],
      testMatch: /(?:publication|dialect|document-embeds|images)\.spec\.ts/u,
      use: {
        extraHTTPHeaders: { "cf-connecting-ip": "192.0.2.3" },
        colorScheme: "light",
        viewport: { width: 390, height: 844 },
      },
    },
    {
      name: "phone-dark-reduced-motion",
      dependencies: ["fixtures"],
      testMatch: /(?:publication|dialect|document-embeds|images)\.spec\.ts/u,
      use: {
        extraHTTPHeaders: { "cf-connecting-ip": "192.0.2.4" },
        colorScheme: "dark",
        viewport: { width: 390, height: 844 },
      },
    },
    {
      name: "owner-phone-light",
      dependencies: ["desktop-light", "desktop-dark", "phone-light", "phone-dark-reduced-motion"],
      testMatch: /(?:owner|errors)\.spec\.ts/u,
      use: {
        extraHTTPHeaders: { "cf-connecting-ip": "192.0.2.5" },
        colorScheme: "light",
        storageState: "apps/web/__test__/.auth/owner.json",
        viewport: { width: 390, height: 844 },
      },
    },
    {
      name: "owner-desktop-light",
      dependencies: ["owner-phone-light"],
      testMatch: /(?:owner|errors)\.spec\.ts/u,
      use: {
        extraHTTPHeaders: { "cf-connecting-ip": "192.0.2.6" },
        colorScheme: "light",
        storageState: "apps/web/__test__/.auth/owner.json",
        viewport: { width: 1440, height: 1000 },
      },
    },
  ],
  webServer: {
    command:
      "rm -rf apps/web/.void/test-state && cd apps/web && KNOWLEDGE_TEST=1 pnpm exec vp preview --host 127.0.0.1 --strictPort",
    reuseExistingServer: false,
    timeout: 180_000,
    url: baseURL,
  },
});
