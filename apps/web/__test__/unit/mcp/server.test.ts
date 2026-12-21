import { beforeEach, expect, it, vi } from "vite-plus/test";

import { Route } from "@/routes/api/mcp";
import { call } from "../routes/call";

const service = vi.hoisted(() => ({
  createArticleFromDocuments: vi.fn(),
  deleteArticle: vi.fn(),
  getOwnerArticle: vi.fn(),
  listOwnerArticles: vi.fn(),
  listOwnerTags: vi.fn(),
  setArticleVisibility: vi.fn(),
  updateArticleFromDocuments: vi.fn(),
}));
const search = vi.hoisted(() => vi.fn());
const owner = vi.hoisted(() => vi.fn<() => Promise<boolean>>());
vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@/articles", () => ({ searchArticles: search }));
vi.mock("@/articles/service", () => service);
vi.mock("@/auth/owner", () => ({ isOwnerRequest: owner }));

const id = "11111111-1111-4111-8111-111111111111";
const version = {
  id,
  expectedHash: "a".repeat(64),
  expectedUpdatedAt: "2026-09-01T00:00:00.000Z",
};
const send = (method: string, params: object, headers: Record<string, string> = {}) =>
  call(Route, "POST", "/api/mcp", {
    headers: {
      accept: "application/json, text/event-stream",
      authorization: "Bearer token",
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });

async function reply(response: Response) {
  return JSON.parse((await response.text()).replace(/^[^{]*/u, ""));
}
const tool = async (name: string, input: object) =>
  (await reply(await send("tools/call", { name, arguments: input }))).result;

beforeEach(() => {
  vi.resetAllMocks();
  owner.mockResolvedValue(true);
});

it("owner token", async () => {
  const anonymous = await call(Route, "POST", "/api/mcp", { body: "{}" });
  expect(anonymous.status).toBe(401);
  expect(anonymous.headers.get("www-authenticate")).toBe(
    'Bearer resource_metadata="https://blog.kawa.ee/.well-known/oauth-protected-resource"',
  );
  expect(owner).not.toHaveBeenCalled();
  owner.mockResolvedValue(false);
  expect((await send("tools/list", {})).status).toBe(401);
});

it("stateless POST", async () => {
  expect((await send("tools/list", {}, { "mcp-session-id": "1" })).status).toBe(400);
  const response = await call(Route, "GET", "/api/mcp");
  expect(response.status).toBe(405);
  expect(response.headers.get("allow")).toBe("POST");
});

it("destructive hints", async () => {
  const { result } = await reply(await send("tools/list", {}));
  const tools: { name: string; annotations: { destructiveHint: boolean } }[] = result.tools;
  expect(tools).toHaveLength(8);
  expect(
    tools.filter(({ annotations }) => annotations.destructiveHint).map(({ name }) => name),
  ).toEqual(["delete_article"]);
});

it("tools", async () => {
  service.createArticleFromDocuments.mockResolvedValue({ id });
  service.getOwnerArticle.mockResolvedValue({ id });
  service.listOwnerArticles.mockResolvedValue({ articles: [], nextCursor: null });
  service.updateArticleFromDocuments.mockResolvedValue({ status: "updated", article: { id } });
  service.deleteArticle.mockResolvedValue(true);
  service.setArticleVisibility.mockResolvedValue({ id });
  service.listOwnerTags.mockResolvedValue([{ path: "daily", count: 1 }]);
  search.mockResolvedValue([{ id }]);
  const calls: [string, object, object][] = [
    ["create_article", { document: "text" }, { article: { id } }],
    ["get_article", { id }, { article: { id } }],
    ["list_articles", { tags: ["daily"] }, { articles: [], nextCursor: null }],
    ["update_article", { ...version, document: "text" }, { article: { id } }],
    ["delete_article", version, { id, deleted: true }],
    [
      "search_articles",
      { query: "nas" },
      { type: "article-search-results", query: "nas", articles: [{ id }] },
    ],
    ["list_tags", { parent: "daily" }, { tags: [{ path: "daily", count: 1 }] }],
    ["set_visibility", { ...version, visibility: "private" }, { article: { id } }],
  ];
  for (const [name, input, expected] of calls)
    expect(await tool(name, input), name).toMatchObject({ structuredContent: expected });
  expect(service.createArticleFromDocuments).toHaveBeenCalledWith({}, { zh: "text" });
  expect(service.listOwnerArticles).toHaveBeenCalledWith(
    {},
    { cursor: undefined, limit: 20, tags: ["daily"], visibility: undefined },
  );
  expect(search).toHaveBeenCalledWith({}, "owner", "nas", 10);
});

it("tool errors", async () => {
  service.getOwnerArticle.mockResolvedValue(null);
  service.deleteArticle.mockResolvedValue(false);
  service.setArticleVisibility.mockResolvedValue(null);
  const changed = [{ type: "text", text: "Article changed or was not found" }];
  expect(await tool("get_article", { id })).toMatchObject({
    isError: true,
    content: [{ type: "text", text: "Article not found" }],
  });
  expect(await tool("delete_article", version)).toMatchObject({ isError: true, content: changed });
  expect(await tool("set_visibility", { ...version, visibility: "public" })).toMatchObject({
    isError: true,
    content: changed,
  });
});
