import { expect, it } from "vite-plus/test";

import { localizedAlternates, localizedPath } from "@/i18n/registry";

it("keeps Chinese on the bare path and adds ?lang for translations", () => {
  expect(localizedPath("/rss.xml", "zh")).toBe("/rss.xml");
  expect(localizedPath("/rss.xml", "en")).toBe("/rss.xml?lang=en");
  expect(localizedPath("/articles/a", "ja")).toBe("/articles/a?lang=ja");
});

it("names existing editions and the bare path as x-default", () => {
  expect(localizedAlternates("/articles/a", ["zh", "en"], "https://knowledge.example")).toEqual([
    { hrefLang: "zh-CN", href: "https://knowledge.example/articles/a" },
    { hrefLang: "en", href: "https://knowledge.example/articles/a?lang=en" },
    { hrefLang: "x-default", href: "https://knowledge.example/articles/a" },
  ]);
  expect(localizedAlternates("/articles/a", ["zh"], "https://knowledge.example")).toEqual([]);
});
