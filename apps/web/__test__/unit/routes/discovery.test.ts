import type { ArticleSummary } from "@my-blog/content";
import { beforeEach, expect, it, vi } from "vite-plus/test";

import { Route as aiCatalog } from "@/routes/[.]well-known/ai-catalog[.]json";
import { Route as apiCatalog } from "@/routes/[.]well-known/api-catalog";
import { Route as protectedResource } from "@/routes/[.]well-known/oauth-protected-resource";
import { Route as serverCard } from "@/routes/api/mcp_.server-card";
import { Route as openapi } from "@/routes/api/openapi[.]json";
import { Route as image } from "@/routes/img.$name";
import { Route as llms } from "@/routes/llms[.]txt";
import { Route as robots } from "@/routes/robots[.]txt";
import { Route as rss } from "@/routes/rss[.]xml";
import { Route as sitemap } from "@/routes/sitemap[.]xml";
import { call } from "./call";

const reads = vi.hoisted(() => ({
  summaries: vi.fn<() => Promise<ArticleSummary[]>>(),
  object: vi.fn(),
}));
vi.mock("cloudflare:workers", () => ({
  env: { SITE_URL: "https://blog.kawa.ee", KNOWLEDGE_BUCKET: { get: reads.object } },
}));
vi.mock("@/articles", () => ({ listPublicArticleSummaries: reads.summaries }));

const id = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.resetAllMocks();
  reads.summaries.mockResolvedValue([
    {
      id,
      editions: {
        zh: { title: "知识", summary: "摘要" },
        en: { title: "Knowledge", summary: "Summary" },
      },
      tags: ["daily"],
      visibility: "public",
      contentHash: "a".repeat(64),
      createdAt: "2026-09-01T00:00:00.000Z",
      updatedAt: "2026-09-02T00:00:00.000Z",
    },
  ]);
});

it("sitemap languages", async () => {
  const response = await call(sitemap, "GET", "/sitemap.xml");
  expect(response.headers.get("content-type")).toBe("application/xml; charset=utf-8");
  const xml = await response.text();
  expect(xml.match(/<url>/gu)).toHaveLength(5);
  expect(xml).toContain(`<loc>https://blog.kawa.ee/articles/${id}</loc>`);
  expect(xml).toContain("<lastmod>2026-09-02T00:00:00.000Z</lastmod>");
  expect(xml).not.toMatch(new RegExp(`hreflang="ja" href="[^"]*${id}`, "u"));
});

it("empty sitemap", async () => {
  reads.summaries.mockResolvedValue([]);
  const xml = await (await call(sitemap, "GET", "/sitemap.xml")).text();
  expect(xml.match(/<url>/gu)).toHaveLength(3);
  expect(xml).not.toContain("<lastmod>");
});

it("feed language", async () => {
  expect(await (await call(rss, "GET", "/rss.xml")).text()).toContain("知识");
  expect(await (await call(rss, "GET", "/rss.xml?lang=en")).text()).toContain("Knowledge");
  expect((await call(rss, "GET", "/rss.xml?lang=fr")).status).toBe(400);
});

it("crawler documents", async () => {
  const rules = await (await call(robots, "GET", "/robots.txt")).text();
  expect(rules).toContain("Disallow: /api/\n");
  expect(rules).toContain("Sitemap: https://blog.kawa.ee/sitemap.xml");
  expect(await (await call(llms, "GET", "/llms.txt")).text()).toContain(
    `https://blog.kawa.ee/articles/${id}`,
  );
  expect(await (await call(openapi, "GET", "/api/openapi.json")).json()).toHaveProperty("openapi");
  const catalog = await call(apiCatalog, "GET", "/.well-known/api-catalog");
  expect(catalog.headers.get("link")).toBe(
    '<https://blog.kawa.ee/.well-known/api-catalog>; rel="api-catalog"',
  );
  const resource = await call(protectedResource, "GET", "/.well-known/oauth-protected-resource");
  expect(await resource.json()).toMatchObject({
    resource: "https://blog.kawa.ee",
    authorization_servers: ["https://auth.yiming1234.cn/api/auth"],
  });
});

it("MCP discovery", async () => {
  const catalog = await call(aiCatalog, "GET", "/.well-known/ai-catalog.json");
  expect(catalog.headers.get("content-type")).toBe("application/ai-catalog+json");
  expect(await catalog.json()).toMatchObject({
    entries: [{ url: "https://blog.kawa.ee/api/mcp/server-card" }],
  });
  const card = await call(serverCard, "GET", "/api/mcp/server-card");
  expect(card.headers.get("content-type")).toBe("application/mcp-server-card+json");
  expect(card.headers.get("access-control-allow-origin")).toBe("*");
  expect(await card.json()).toMatchObject({
    remotes: [{ type: "streamable-http", url: "https://blog.kawa.ee/api/mcp" }],
  });
});

it.each([
  sitemap,
  rss,
  robots,
  llms,
  openapi,
  aiCatalog,
  apiCatalog,
  serverCard,
  protectedResource,
])("read-only discovery", async (route) => {
  const response = await call(route, "POST", "/");
  expect(response.status).toBe(405);
  expect(response.headers.get("allow")).toBe("GET, HEAD");
});

it("stored images", async () => {
  reads.object.mockResolvedValueOnce({
    body: "image",
    httpEtag: '"etag"',
    writeHttpMetadata: (headers: Headers) => headers.set("content-type", "image/webp"),
  });
  const found = await call(image, "GET", "/img/a.webp", {}, { name: "a.webp" });
  expect(reads.object).toHaveBeenCalledWith("knowledge/img/a.webp");
  expect(Object.fromEntries(found.headers)).toEqual({
    "cache-control": "public, max-age=31536000, immutable",
    "content-type": "image/webp",
    etag: '"etag"',
  });
  reads.object.mockResolvedValueOnce(null);
  expect((await call(image, "GET", "/img/b", {}, { name: "b" })).status).toBe(404);
});
