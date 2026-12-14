import { parseArticleDocuments } from "@my-blog/content";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { readIndex } from "@/articles/persistence/store";
import {
  createArticle,
  deleteArticle,
  saveArticleTranslation,
  setArticleVisibility,
  updateArticle,
} from "@/articles/persistence/write";

import { resetStorage, storage } from "./memory-storage";

vi.mock("cloudflare:workers", async () => {
  const { storage } = await import("./memory-storage");
  return { env: { KNOWLEDGE_BUCKET: storage.bucket, KNOWLEDGE_CACHE: storage.kv } };
});

const source = (title: string, body: string) =>
  `---\ntitle: ${title}\nsummary: ${title} summary\ntags: [notes]\n---\n${body}`;
const documents = (title: string, body: string) =>
  parseArticleDocuments({ zh: source(title, body) });
async function translated(title: string) {
  const { editions } = await parseArticleDocuments({
    zh: source("源", "正文"),
    en: source(title, "Body"),
  });
  if (!editions.en) throw new Error("Expected an English edition");
  return editions.en;
}

const zhKey = "knowledge/article/zh.md";
const enKey = "knowledge/article/i18n/en.md";

async function created() {
  const document = await documents("First", "First body");
  const row = await createArticle(env, "article", document);
  return { document, row };
}

beforeEach(() => {
  resetStorage();
  vi.restoreAllMocks();
});

describe("article creation", () => {
  it("stores canonical Chinese Markdown before a public row", async () => {
    const { document, row } = await created();
    expect(row).toMatchObject({ id: "article", title: "First", visibility: "public" });
    expect(storage.objects.get(zhKey)).toMatchObject({ contentHash: document.contentHash });
  });

  it("returns the existing row for a repeated submission", async () => {
    const { row } = await created();
    const again = await createArticle(env, "article", await documents("Other", "Other body"));
    expect(again).toEqual(row);
  });

  it("removes the new Markdown when the index cannot be written", async () => {
    storage.rejected.add("knowledge/index.json");
    await expect(created()).rejects.toThrow("kept changing");
    expect(storage.objects.has(zhKey)).toBe(false);
  });
});

describe("article updates", () => {
  it("switches content and drops the previous cache version", async () => {
    const { document, row } = await created();
    storage.cache.set(`articles/article/${document.contentHash}/zh.json`, "{}");
    const next = await documents("Second", "Second body");
    const updated = await updateArticle(env, "article", row.contentHash, next, "private");
    expect(updated).toMatchObject({
      title: "Second",
      contentHash: next.contentHash,
      visibility: "private",
    });
    expect(storage.objects.get(zhKey)).toMatchObject({ contentHash: next.contentHash });
    expect(storage.cache.size).toBe(0);
  });

  it("ignores a stale expected hash", async () => {
    await created();
    const next = await documents("Second", "Second body");
    await expect(updateArticle(env, "article", "stale", next)).resolves.toBeUndefined();
    await expect(updateArticle(env, "missing", "stale", next)).resolves.toBeUndefined();
  });

  it("restores the previous Markdown when the row cannot switch", async () => {
    const { document, row } = await created();
    storage.rejected.add("knowledge/index.json");
    const next = await documents("Second", "Second body");
    await expect(updateArticle(env, "article", row.contentHash, next)).rejects.toThrow();
    expect(storage.objects.get(zhKey)).toMatchObject({ contentHash: document.contentHash });
  });

  it("refuses to update when canonical Markdown is missing", async () => {
    const { row } = await created();
    storage.objects.delete(zhKey);
    const next = await documents("Second", "Second body");
    await expect(updateArticle(env, "article", row.contentHash, next)).rejects.toThrow(
      "Canonical Chinese Markdown is missing",
    );
  });

  it("refuses to overwrite Markdown from another version", async () => {
    const { row } = await created();
    const stored = storage.objects.get(zhKey);
    if (!stored) throw new Error("Expected stored Markdown");
    storage.objects.set(zhKey, { ...stored, contentHash: "other" });
    const next = await documents("Second", "Second body");
    await expect(updateArticle(env, "article", row.contentHash, next)).rejects.toThrow(
      "Article version changed",
    );
  });
});

describe("article translations", () => {
  it("stores a translation for the current source", async () => {
    const { row } = await created();
    const saved = await saveArticleTranslation(
      env,
      "article",
      "en",
      row.contentHash,
      await translated("English"),
    );
    expect(saved).toEqual(row);
    expect(storage.objects.get(enKey)).toMatchObject({ contentHash: row.contentHash });
    expect((await readIndex(env)).translations).toEqual([
      expect.objectContaining({ articleId: "article", locale: "en", title: "English" }),
    ]);
  });

  it("ignores translations of another source version", async () => {
    await created();
    await expect(
      saveArticleTranslation(env, "article", "en", "stale", await translated("English")),
    ).resolves.toBeUndefined();
  });

  it("edits a translation together with the article version", async () => {
    const { row } = await created();
    await saveArticleTranslation(env, "article", "en", row.contentHash, await translated("One"));
    const stale = { expectedUpdatedAt: "stale" };
    await expect(
      saveArticleTranslation(env, "article", "en", row.contentHash, await translated("Two"), stale),
    ).resolves.toBeUndefined();
    const edited = await saveArticleTranslation(
      env,
      "article",
      "en",
      row.contentHash,
      await translated("Two"),
      { expectedUpdatedAt: row.updatedAt, visibility: "private" },
    );
    expect(edited).toMatchObject({ visibility: "private" });
    expect(edited).not.toMatchObject({ updatedAt: row.updatedAt });
    expect((await readIndex(env)).translations).toEqual([
      expect.objectContaining({ title: "Two" }),
    ]);
  });

  it("removes new translation Markdown when the index cannot be written", async () => {
    const { row } = await created();
    storage.rejected.add("knowledge/index.json");
    await expect(
      saveArticleTranslation(env, "article", "en", row.contentHash, await translated("English")),
    ).rejects.toThrow();
    expect(storage.objects.has(enKey)).toBe(false);
  });

  it("restores previous translation Markdown when an edit conflicts", async () => {
    const { row } = await created();
    await saveArticleTranslation(env, "article", "en", row.contentHash, await translated("One"));
    const previous = storage.objects.get(enKey);
    if (!previous) throw new Error("Expected stored translation");
    storage.rejected.add("knowledge/index.json");
    await expect(
      saveArticleTranslation(env, "article", "en", row.contentHash, await translated("Two"), {
        expectedUpdatedAt: row.updatedAt,
      }),
    ).rejects.toThrow();
    expect(storage.objects.get(enKey)).toMatchObject({ body: previous.body });
  });
});

describe("article visibility and deletion", () => {
  it("withdraws an article and clears its public cache", async () => {
    const { document, row } = await created();
    storage.cache.set(`articles/article/${document.contentHash}/zh.json`, "{}");
    await expect(setArticleVisibility(env, "article", "stale", "private")).resolves.toBe(undefined);
    await expect(
      setArticleVisibility(env, "article", row.contentHash, "private"),
    ).resolves.toMatchObject({ visibility: "private" });
    expect(storage.cache.size).toBe(0);
    await expect(
      setArticleVisibility(env, "article", row.contentHash, "public"),
    ).resolves.toMatchObject({ visibility: "public" });
  });

  it("deletes Markdown, translations and the row", async () => {
    const { row } = await created();
    await saveArticleTranslation(env, "article", "en", row.contentHash, await translated("One"));
    await expect(deleteArticle(env, "article", "stale")).resolves.toBe(false);
    await expect(deleteArticle(env, "article", row.contentHash)).resolves.toBe(true);
    expect([...storage.objects.keys()]).toEqual(["knowledge/index.json"]);
    expect(await readIndex(env)).toEqual({ articles: [], translations: [] });
  });

  it("stops deletion when Markdown changed underneath", async () => {
    const { row } = await created();
    vi.spyOn(storage.bucket, "head").mockResolvedValue({ etag: "changed" });
    await expect(deleteArticle(env, "article", row.contentHash)).rejects.toThrow(
      "changed before deleting",
    );
  });
});
