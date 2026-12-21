import { beforeEach, expect, it, vi } from "vite-plus/test";
import type { ArticleSummary } from "@my-blog/content";
import { ImageResponse } from "workers-og";
import { renderOpenGraphImage } from "@/routes/articles/$id_/opengraph-image";

const reads = vi.hoisted(() => ({
  metadata: vi.fn<() => Promise<ArticleSummary | null>>(),
  cache: vi.fn(),
  asset: vi.fn(),
  put: vi.fn(),
}));
vi.mock("@/articles", () => ({ getArticleMetadata: reads.metadata }));
vi.mock("cloudflare:workers", () => ({
  env: {
    SITE_URL: "https://example.com",
    KNOWLEDGE_CACHE: { get: reads.cache, put: reads.put },
    ASSETS: { fetch: reads.asset },
  },
}));
vi.mock("workers-og", () => ({ ImageResponse: vi.fn() }));

const article: ArticleSummary = {
  id: "11111111-1111-4111-8111-111111111111",
  editions: { zh: { title: "知识", summary: "摘要" } },
  tags: [],
  visibility: "public",
  contentHash: "a".repeat(64),
  createdAt: "2026-09-01T00:00:00.000Z",
  updatedAt: "2026-09-01T00:00:00.000Z",
};
beforeEach(() => {
  vi.resetAllMocks();
  reads.metadata.mockResolvedValue(article);
  reads.cache.mockResolvedValue(new Uint8Array([1, 2, 3]).buffer);
});

it("checks visibility before cached images and rejects a withdrawn article", async () => {
  const request = new Request(
    `https://example.com/articles/example/opengraph-image?v=${article.contentHash}-4`,
  );
  const params = { id: "example" };
  const publicImage = await renderOpenGraphImage({ request, params });
  expect(publicImage.status).toBe(200);
  expect(publicImage.headers.get("cache-control")).toBe("no-store");
  expect(reads.metadata).toHaveBeenCalledBefore(reads.cache);
  reads.metadata.mockResolvedValue(null);
  const withdrawn = await renderOpenGraphImage({ request, params });
  expect(withdrawn.status).toBe(404);
  expect(reads.cache).toHaveBeenCalledOnce();
  expect(reads.asset).not.toHaveBeenCalled();
});

it.each(["old-content-4", `${article.contentHash}-1`, ""])(
  "rejects stale image version %s before cache access",
  async (version) => {
    const response = await renderOpenGraphImage({
      request: new Request(`https://example.com/articles/example/opengraph-image?v=${version}`),
      params: { id: "example" },
    });
    expect(response.status).toBe(404);
    expect(reads.cache).not.toHaveBeenCalled();
    expect(reads.asset).not.toHaveBeenCalled();
  },
);

it("propagates cache failures instead of disguising them as successful image reads", async () => {
  reads.cache.mockRejectedValue(new Error("KV unavailable"));
  await expect(
    renderOpenGraphImage({
      request: new Request(
        `https://example.com/articles/example/opengraph-image?v=${article.contentHash}-4`,
      ),
      params: { id: "example" },
    }),
  ).rejects.toThrow("KV unavailable");
  expect(reads.asset).not.toHaveBeenCalled();
});

it("first render", async () => {
  const image = new Uint8Array([4, 5, 6]).buffer;
  const font = new Uint8Array([7, 8, 9]).buffer;
  const url = `https://example.com/articles/example/opengraph-image?v=${article.contentHash}-4`;
  const render = () =>
    renderOpenGraphImage({ request: new Request(url), params: { id: "example" } });
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  vi.mocked(ImageResponse).mockImplementation(function () {
    return new Response(image);
  });
  reads.cache.mockResolvedValue(null);

  reads.asset.mockResolvedValueOnce(new Response(null, { status: 404 }));
  await expect(render()).rejects.toThrow("Open Graph base could not be loaded");
  reads.asset.mockResolvedValue(new Response("base"));
  fetcher.mockResolvedValueOnce(new Response("no font"));
  await expect(render()).rejects.toThrow("Open Graph font could not be loaded");
  expect(reads.put).not.toHaveBeenCalled();

  fetcher
    .mockResolvedValueOnce(new Response("src: url(https://fonts.gstatic.com/a.ttf)"))
    .mockResolvedValueOnce(new Response(font));
  const response = await render();
  expect(await response.arrayBuffer()).toEqual(image);
  expect(fetcher).toHaveBeenLastCalledWith("https://fonts.gstatic.com/a.ttf");
  expect(reads.put.mock.calls).toEqual([
    [expect.stringMatching(/^og-font\/[0-9a-f]{16}$/u), font, { expirationTtl: 2_592_000 }],
    [`og/${article.id}/${article.contentHash}-4.png`, image, { expirationTtl: 86_400 }],
  ]);
  vi.unstubAllGlobals();
});
