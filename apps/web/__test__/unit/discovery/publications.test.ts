import type { ArticleLocale, ArticleSummary } from "@my-blog/content";
import { describe, expect, it } from "vite-plus/test";

import { createLlmsFullText, createLlmsText, createRssFeed } from "@/discovery/publications";

const publicArticle = {
  id: "6d4f2e69-80ac-4ba5-94b1-6f83d8d5cf1b",
  editions: {
    zh: {
      title: "XML <与> [Markdown]",
      summary: "第一行 & details\n第二行",
    },
  },
  tags: ["engineering/publishing"],
  visibility: "public",
  contentHash: "a".repeat(64),
  createdAt: "2026-08-20T01:02:03.000Z",
  updatedAt: "2026-08-21T04:05:06.000Z",
} satisfies ArticleSummary;

const privateArticle = {
  ...publicArticle,
  id: "0d092880-a7ba-40b0-a338-72385d3851c0",
  editions: { zh: { title: "Private title", summary: "Private summary" } },
  visibility: "private",
} satisfies ArticleSummary;

const chinese: { code: string; language: ArticleLocale } = { code: "zh-CN", language: "zh" };
const english: { code: string; language: ArticleLocale } = { code: "en", language: "en" };

describe("public discovery serialization", () => {
  const origin = new URL("https://knowledge.example");

  it("creates an escaped RSS feed and excludes private input", () => {
    const rss = createRssFeed([publicArticle, privateArticle], origin, chinese);

    expect(rss).toContain('<rss version="2.0"');
    expect(rss).toContain("XML &lt;与&gt; [Markdown]");
    expect(rss).toContain("第一行 &amp; details\n第二行");
    expect(rss).toContain("Thu, 20 Aug 2026 01:02:03 GMT");
    expect(rss).toContain(
      "https://knowledge.example/articles/6d4f2e69-80ac-4ba5-94b1-6f83d8d5cf1b",
    );
    expect(rss).not.toContain("Private title");
    expect(rss).not.toContain(privateArticle.id);
  });

  it("keeps bare Chinese links in the default feed", () => {
    const rss = createRssFeed([publicArticle], origin, chinese);

    expect(rss).toContain("<language>zh-CN</language>");
    expect(rss).toContain('<atom:link href="https://knowledge.example/rss.xml" rel="self"');
    expect(rss).toContain(
      "<link>https://knowledge.example/articles/6d4f2e69-80ac-4ba5-94b1-6f83d8d5cf1b</link>",
    );
    expect(rss).toContain(
      '<guid isPermaLink="true">https://knowledge.example/articles/6d4f2e69-80ac-4ba5-94b1-6f83d8d5cf1b</guid>',
    );
  });

  it("uses translated editions and keeps Chinese for untranslated articles", () => {
    const translated: ArticleSummary = {
      ...publicArticle,
      editions: {
        ...publicArticle.editions,
        en: { title: "English title", summary: "English summary" },
      },
    };
    const untranslated: ArticleSummary = {
      ...publicArticle,
      id: "5c3c4f0e-7d0b-4a52-8f43-1a7d1c2c9e10",
      editions: { zh: { title: "仅中文", summary: "没有译文" } },
    };

    const rss = createRssFeed([translated, untranslated], origin, english);

    expect(rss).toContain("<language>en</language>");
    expect(rss).toContain('<atom:link href="https://knowledge.example/rss.xml?lang=en" rel="self"');
    expect(rss).toContain("<title>English title</title>");
    expect(rss).toContain("<title>仅中文</title>");
    expect(rss).toContain(
      "<link>https://knowledge.example/articles/5c3c4f0e-7d0b-4a52-8f43-1a7d1c2c9e10?lang=en</link>",
    );
  });

  it("creates a concise Markdown index and excludes private input", () => {
    const text = createLlmsText([publicArticle, privateArticle], origin);

    expect(text).toContain("# my blog");
    expect(text).toContain(
      "- [REST API](https://knowledge.example/api/openapi.json): https://knowledge.example/api for articles",
    );
    expect(text.indexOf("## API")).toBeLessThan(text.indexOf("## Articles"));
    expect(text).toContain(
      "- [XML <与> \\[Markdown\\]](https://knowledge.example/articles/6d4f2e69-80ac-4ba5-94b1-6f83d8d5cf1b.md): 第一行 & details 第二行",
    );
    expect(text).not.toContain("Private title");
    expect(text).not.toContain(privateArticle.id);
  });

  it("joins article Markdown under its canonical address", () => {
    expect(createLlmsFullText([{ id: "a", markdown: "# 正文\n" }], origin)).toBe(
      "# my blog\n\n> Pleasure1234's public multilingual knowledge library.\n\nSource: https://knowledge.example/articles/a\n\n# 正文\n",
    );
  });

  it("emits valid empty representations", () => {
    expect(createRssFeed([], origin, chinese)).not.toContain("<item>");
    expect(createLlmsText([], origin)).toContain("No public articles are available.");
  });
});
