import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import worker from "@/server";

const state = vi.hoisted(() => ({
  render: vi.fn<(request: Request) => Promise<Response>>(),
  readIndex: vi.fn(),
  pages: new Map<string, Response>(),
  waitUntil: vi.fn<(promise: Promise<unknown>) => void>(),
}));

vi.mock("cloudflare:workers", () => ({
  DurableObject: class {},
  env: { CF_VERSION_METADATA: { id: "deployment" } },
}));
vi.mock("@tanstack/react-start/server-entry", () => ({ default: { fetch: state.render } }));
vi.mock("@/articles/persistence/store", () => ({ readIndex: state.readIndex }));

const row = (id: string, visibility: "public" | "private", updatedAt: string) => ({
  id,
  visibility,
  updatedAt,
});

const html = (headers: Record<string, string> = {}) =>
  new Response("<html></html>", { headers: { "content-type": "text/html", ...headers } });

const fetchPage = (url: string, init: RequestInit = {}): Promise<Response> =>
  Reflect.apply(worker.fetch, worker, [
    new Request(url, init),
    { ...env },
    { waitUntil: state.waitUntil },
  ]);

beforeEach(() => {
  state.pages.clear();
  state.render.mockReset().mockImplementation(async () => html());
  state.waitUntil.mockReset();
  state.readIndex.mockReset().mockResolvedValue({
    articles: [row("public", "public", "2026-01-01"), row("private", "private", "2026-02-01")],
    translations: [],
  });
  vi.stubGlobal("caches", {
    open: async () => ({
      match: async (key: URL) => state.pages.get(key.href),
      put: async (key: URL, response: Response) => {
        state.pages.set(key.href, response);
      },
    }),
  });
});

describe("worker entry", () => {
  it("answers deployment readiness", async () => {
    const response = await fetchPage("https://knowledge.example/__void/ready");
    await expect(response.json()).resolves.toEqual({ ready: true, versionId: "deployment" });
    expect(state.render).not.toHaveBeenCalled();
  });

  it("renders non-page and personal requests without the index", async () => {
    await fetchPage("https://knowledge.example/explore");
    await fetchPage("https://knowledge.example/articles/a/b");
    await fetchPage("https://knowledge.example/", { headers: { cookie: "session=1" } });
    await fetchPage("https://knowledge.example/api/articles", { method: "POST" });
    expect(state.render).toHaveBeenCalledTimes(4);
    expect(state.readIndex).not.toHaveBeenCalled();
    expect(state.pages.size).toBe(0);
  });

  it("marks uncached HTML private and advertises discovery on home", async () => {
    const response = await fetchPage("https://knowledge.example/", {
      headers: { cookie: "session=1" },
    });
    expect(response.headers.get("cache-control")).toBe(
      "private, no-cache, no-store, max-age=0, must-revalidate",
    );
    expect(response.headers.get("link")).toContain('rel="api-catalog"');
  });

  it("relaxes the referrer policy only on localhost", async () => {
    const local = await fetchPage("http://localhost/explore");
    const remote = await fetchPage("https://knowledge.example/explore");
    expect(local.headers.get("referrer-policy")).toBe("no-referrer-when-downgrade");
    expect(remote.headers.has("referrer-policy")).toBe(false);
  });

  it("serves anonymous public pages from the edge cache", async () => {
    const first = await fetchPage("https://knowledge.example/articles/public");
    expect(first.headers.get("cache-control")).toBe("private, no-cache");
    expect(state.waitUntil).toHaveBeenCalledOnce();
    const [key] = state.pages.keys();
    expect(key).toContain("__version=2-2026-02-01");
    expect(key).toContain("__deployment=deployment");
    const second = await fetchPage("https://knowledge.example/articles/public");
    expect(await second.text()).toBe("<html></html>");
    expect(second.headers.get("cache-control")).toBe("private, no-cache");
    expect([first.headers.get("vary"), second.headers.get("vary")]).toEqual(["Accept", "Accept"]);
    expect(state.render).toHaveBeenCalledOnce();
  });

  it("index shared with the page", async () => {
    await fetchPage("https://knowledge.example/articles/public");
    expect(state.readIndex.mock.calls[0]?.[0]).toBe(env);
  });

  it("negotiates article Markdown", async () => {
    await fetchPage("https://knowledge.example/articles/public?lang=en", {
      headers: { accept: "text/markdown, text/html" },
    });
    expect(state.render).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ url: "https://knowledge.example/articles/public.md?lang=en" }),
    );
    expect(state.pages.size).toBe(0);
  });

  it("home Markdown negotiation", async () => {
    const response = await fetchPage("https://knowledge.example/", {
      headers: { accept: "text/markdown" },
    });
    expect(state.render).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ url: "https://knowledge.example/llms.txt" }),
    );
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("vary")).toBe("Accept");
    expect(state.pages.size).toBe(0);
  });

  it("never caches private or unknown articles", async () => {
    await fetchPage("https://knowledge.example/articles/private");
    await fetchPage("https://knowledge.example/articles/missing");
    expect(state.render).toHaveBeenCalledTimes(2);
    expect(state.pages.size).toBe(0);
  });

  it("misses the cache after the index changes", async () => {
    await fetchPage("https://knowledge.example/");
    state.readIndex.mockResolvedValue({
      articles: [row("public", "public", "2026-03-01")],
      translations: [],
    });
    await fetchPage("https://knowledge.example/");
    expect(state.render).toHaveBeenCalledTimes(2);
    expect(state.pages.size).toBe(2);
  });

  it("does not store failed or cookie-setting responses", async () => {
    state.render.mockResolvedValueOnce(new Response("missing", { status: 404 }));
    await fetchPage("https://knowledge.example/");
    state.render.mockResolvedValueOnce(html({ "set-cookie": "locale=en" }));
    await fetchPage("https://knowledge.example/");
    expect(state.pages.size).toBe(0);
  });
});
