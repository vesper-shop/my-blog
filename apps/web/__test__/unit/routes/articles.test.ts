import { beforeEach, expect, it, vi } from "vite-plus/test";

import { InvalidArticleInputError } from "@/articles/input-error";
import { Route as article } from "@/routes/api/articles/$id";
import { Route as articles } from "@/routes/api/articles/index";
import { Route as tags } from "@/routes/api/tags";
import { call } from "./call";

const service = vi.hoisted(() => ({
  createArticleFromDocuments: vi.fn(),
  createArticleFromDraft: vi.fn(),
  deleteArticle: vi.fn(),
  getOwnerArticle: vi.fn(),
  listOwnerArticles: vi.fn(),
  listOwnerTags: vi.fn(),
  setArticleVisibility: vi.fn(),
  updateArticleFromDocuments: vi.fn(),
  updateArticleFromDraft: vi.fn(),
  updateArticleTranslationFromDraft: vi.fn(),
}));
const search = vi.hoisted(() => vi.fn());
const owner = vi.hoisted(() => vi.fn<() => Promise<boolean>>());
vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@/articles", () => ({ searchArticles: search }));
vi.mock("@/articles/service", async () => ({
  ...service,
  InvalidArticleInputError: (await import("@/articles/input-error")).InvalidArticleInputError,
}));
vi.mock("@/auth/owner", () => ({
  isOwnerRequest: owner,
  unauthorizedResponse: () => new Response(null, { status: 401 }),
}));

const id = "11111111-1111-4111-8111-111111111111";
const version = {
  expectedHash: "a".repeat(64),
  expectedUpdatedAt: "2026-09-01T00:00:00.000Z",
};
const draft = { title: "Title", summary: "Summary", body: "Body", tags: ["daily"] };
const documents = { zh: "document" };
const updated = { status: "updated", article: { id } };
const one = (method: string, body: object | null = null) =>
  call(
    article,
    method,
    `/api/articles/${id}`,
    body === null ? {} : { body: JSON.stringify(body) },
    { id },
  );
const create = (body: string) => call(articles, "POST", "/api/articles", { body });

beforeEach(() => {
  vi.resetAllMocks();
  owner.mockResolvedValue(true);
});

it("owner only", async () => {
  owner.mockResolvedValue(false);
  const responses = await Promise.all([
    call(articles, "GET", "/api/articles?search=x"),
    create(JSON.stringify(draft)),
    call(tags, "GET", "/api/tags"),
    one("GET"),
    one("PATCH", { ...version, visibility: "public" }),
    one("DELETE", version),
  ]);
  expect(responses.map(({ status }) => status)).toEqual([401, 401, 401, 401, 401, 401]);
  for (const operation of [...Object.values(service), search])
    expect(operation).not.toHaveBeenCalled();
});

it("list and search", async () => {
  service.listOwnerArticles.mockResolvedValue({ articles: [], nextCursor: "next" });
  search.mockResolvedValue([{ id }]);
  const listed = await call(articles, "GET", "/api/articles?tags=a,b&visibility=private&limit=5");
  expect(await listed.json()).toEqual({ articles: [], nextCursor: "next" });
  expect(service.listOwnerArticles).toHaveBeenCalledWith(
    {},
    { visibility: "private", tags: ["a", "b"], cursor: undefined, limit: 5 },
  );
  const found = await call(articles, "GET", "/api/articles?search=nas&limit=3");
  expect(await found.json()).toEqual({ articles: [{ id }], nextCursor: null });
  expect(search).toHaveBeenCalledWith({}, "owner", "nas", 3);
  expect((await call(articles, "GET", "/api/articles?limit=0")).status).toBe(422);
});

it("create", async () => {
  service.createArticleFromDraft.mockResolvedValue({ id });
  service.createArticleFromDocuments.mockResolvedValue({ id });
  for (const input of [draft, { documents }]) {
    const response = await create(JSON.stringify(input));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ article: { id } });
  }
  expect(service.createArticleFromDraft).toHaveBeenCalledExactlyOnceWith({}, draft);
  expect(service.createArticleFromDocuments).toHaveBeenCalledExactlyOnceWith({}, documents);
  expect((await create("{")).status).toBe(422);
  expect((await create("{}")).status).toBe(422);
});

it("invalid content and failures", async () => {
  service.createArticleFromDraft.mockRejectedValueOnce(new InvalidArticleInputError());
  const invalid = await create(JSON.stringify(draft));
  expect(invalid.status).toBe(422);
  expect(await invalid.json()).toEqual({ error: "Invalid article input" });
  service.createArticleFromDraft.mockRejectedValueOnce(new Error("R2 down"));
  await expect(create(JSON.stringify(draft))).rejects.toThrow("R2 down");

  service.updateArticleFromDraft.mockRejectedValueOnce(new InvalidArticleInputError());
  expect((await one("PATCH", { ...version, ...draft })).status).toBe(422);
  service.updateArticleFromDraft.mockRejectedValueOnce(new Error("R2 down"));
  await expect(one("PATCH", { ...version, ...draft })).rejects.toThrow("R2 down");
});

it("read", async () => {
  service.getOwnerArticle.mockResolvedValueOnce({ id }).mockResolvedValueOnce(null);
  expect(await (await one("GET")).json()).toEqual({ article: { id } });
  expect((await one("GET")).status).toBe(404);
});

it("update kinds", async () => {
  const translation = { title: "Title", summary: "Summary", body: "Body", locale: "en" };
  const { expectedHash: hash, expectedUpdatedAt: at } = version;
  service.updateArticleFromDraft.mockResolvedValue(updated);
  service.updateArticleFromDocuments.mockResolvedValue(updated);
  service.updateArticleTranslationFromDraft.mockResolvedValue(updated);
  service.setArticleVisibility.mockResolvedValueOnce({ id }).mockResolvedValueOnce(null);
  for (const input of [draft, { documents }, translation, { visibility: "private" }]) {
    const response = await one("PATCH", { ...version, ...input });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ article: { id } });
  }
  expect(service.updateArticleFromDraft).toHaveBeenCalledExactlyOnceWith({}, id, hash, at, {
    ...version,
    ...draft,
  });
  expect(service.updateArticleFromDocuments).toHaveBeenCalledExactlyOnceWith(
    {},
    id,
    hash,
    at,
    documents,
  );
  expect(service.updateArticleTranslationFromDraft).toHaveBeenCalledExactlyOnceWith(
    {},
    id,
    hash,
    at,
    { ...version, ...translation },
  );
  expect(service.setArticleVisibility).toHaveBeenCalledWith({}, id, hash, at, "private");
  expect((await one("PATCH", { ...version, visibility: "public" })).status).toBe(409);
});

it("rejected updates", async () => {
  service.updateArticleFromDraft
    .mockResolvedValueOnce({ status: "notFound" })
    .mockResolvedValueOnce({ status: "stale" });
  expect((await one("PATCH", { ...version, ...draft })).status).toBe(404);
  expect((await one("PATCH", { ...version, ...draft })).status).toBe(409);
  expect((await one("PATCH", draft)).status).toBe(422);
  expect((await one("PATCH")).status).toBe(422);
});

it("delete", async () => {
  service.deleteArticle.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  expect((await one("DELETE", version)).status).toBe(204);
  expect((await one("DELETE", version)).status).toBe(409);
  expect((await one("DELETE", {})).status).toBe(422);
  expect((await one("DELETE")).status).toBe(422);
  expect(service.deleteArticle).toHaveBeenCalledTimes(2);
});

it("tags", async () => {
  service.listOwnerTags.mockResolvedValue([{ path: "daily/testing", count: 1 }]);
  expect(await (await call(tags, "GET", "/api/tags?parent=daily")).json()).toEqual({
    tags: [{ path: "daily/testing", count: 1 }],
  });
  expect(service.listOwnerTags).toHaveBeenCalledWith({}, "daily");
  expect((await call(tags, "GET", "/api/tags?parent=%2F")).status).toBe(422);
});

it.each([
  [articles, "PUT", "GET, HEAD, POST"],
  [article, "PUT", "DELETE, GET, HEAD, PATCH"],
  [tags, "POST", "GET, HEAD"],
])("allowed methods", async (route, method, allow) => {
  const response = await call(route, method, "/");
  expect(response.status).toBe(405);
  expect(response.headers.get("allow")).toBe(allow);
});
