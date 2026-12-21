import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  createArticleFromDocuments,
  createArticleFromDraft,
  deleteArticle,
  getOwnerArticle,
  InvalidArticleInputError,
  listOwnerArticles,
  listOwnerTags,
  setArticleVisibility,
  updateArticleFromDocuments,
  updateArticleFromDraft,
  updateArticleTranslationFromDraft,
} from "@/articles/service";
import { ArticleWriter } from "@/articles/writer";

import { resetStorage, storage } from "./memory-storage";

const actors = vi.hoisted(() => ({
  writers: new Map<string, unknown>(),
  create: (_name: string): unknown => {
    throw new Error("ArticleWriter is not loaded");
  },
  background: new Array<Promise<unknown>>(),
}));

vi.mock("cloudflare:workers", async () => {
  const { storage } = await import("./memory-storage");
  class DurableObject {
    ctx: unknown;
    env: unknown;
    constructor(ctx: unknown, env: unknown) {
      this.ctx = ctx;
      this.env = env;
    }
  }
  const env = {
    SITE_URL: "https://blog.kawa.ee",
    KNOWLEDGE_BUCKET: storage.bucket,
    KNOWLEDGE_CACHE: storage.kv,
    ARTICLE_WRITER: {
      getByName: (name: string) => {
        if (!actors.writers.has(name)) actors.writers.set(name, actors.create(name));
        return actors.writers.get(name);
      },
    },
  };
  const waitUntil = (task: Promise<unknown>) => {
    actors.background.push(task);
  };
  return { DurableObject, env, waitUntil };
});

actors.create = () => {
  const records = new Map<string, unknown>();
  const ctx = {
    storage: {
      get: async (key: string) => records.get(key),
      put: async (key: string, value: unknown) => {
        records.set(key, value);
      },
    },
  };
  return Reflect.construct(ArticleWriter, [ctx, env]);
};

const submit = vi.fn<typeof fetch>();

const draft = { title: "标题", summary: "摘要", tags: ["notes/daily-life"], body: "正文" };
const source = (title: string) =>
  `---\ntitle: ${title}\nsummary: ${title}\ntags: [notes]\n---\nBody`;

beforeEach(() => {
  resetStorage();
  actors.writers.clear();
  actors.background.length = 0;
  vi.restoreAllMocks();
  submit.mockReset().mockImplementation(async () => new Response(null, { status: 202 }));
  vi.stubGlobal("fetch", submit);
});

afterEach(() => vi.unstubAllGlobals());

describe("article creation", () => {
  it("creates a public article from an editor draft", async () => {
    const article = await createArticleFromDraft(env, draft);
    expect(article).toMatchObject({ visibility: "public", tags: ["notes/daily-life"] });
    expect(article.editions.zh).toMatchObject({ title: "标题", summary: "摘要" });
    await expect(getOwnerArticle(env, article.id)).resolves.toEqual(article);
  });

  it("creates an article with supplied translations", async () => {
    const article = await createArticleFromDocuments(env, {
      zh: source("中文"),
      en: source("English"),
    });
    expect(Object.keys(article.editions).sort()).toEqual(["en", "zh"]);
    expect(article.editions.en).toMatchObject({ title: "English" });
  });

  it("rejects documents that are not article Markdown", async () => {
    await expect(createArticleFromDocuments(env, { zh: "no front matter" })).rejects.toThrow(
      InvalidArticleInputError,
    );
    await expect(createArticleFromDraft(env, { ...draft, title: "" })).rejects.toThrow(
      InvalidArticleInputError,
    );
  });
});

describe("article updates", () => {
  it("reports missing and stale drafts", async () => {
    const article = await createArticleFromDraft(env, draft);
    await expect(updateArticleFromDraft(env, "missing", "hash", "time", draft)).resolves.toEqual({
      status: "notFound",
    });
    await expect(
      updateArticleFromDraft(env, article.id, "stale", article.updatedAt, draft),
    ).resolves.toEqual({ status: "stale" });
  });

  it("updates content and visibility from a draft", async () => {
    const article = await createArticleFromDraft(env, draft);
    const result = await updateArticleFromDraft(
      env,
      article.id,
      article.contentHash,
      article.updatedAt,
      { ...draft, body: "新的正文", visibility: "private" },
    );
    expect(result).toMatchObject({ status: "updated", article: { visibility: "private" } });
  });

  it("updates documents together with their translations", async () => {
    const article = await createArticleFromDocuments(env, { zh: source("一") });
    await expect(
      updateArticleFromDocuments(env, "missing", "hash", "time", { zh: source("二") }),
    ).resolves.toEqual({ status: "notFound" });
    await expect(
      updateArticleFromDocuments(env, article.id, "stale", article.updatedAt, {
        zh: source("二"),
      }),
    ).resolves.toEqual({ status: "stale" });
    const result = await updateArticleFromDocuments(
      env,
      article.id,
      article.contentHash,
      article.updatedAt,
      { zh: source("二"), ja: source("ニ") },
    );
    expect(result).toMatchObject({
      status: "updated",
      article: { editions: { zh: { title: "二" }, ja: { title: "ニ" } } },
    });
  });

  it("edits a translation of the current version", async () => {
    const article = await createArticleFromDocuments(env, {
      zh: source("中文"),
      en: source("English"),
    });
    const translation = { locale: "en" as const, title: "Edited", summary: "Edited", body: "Body" };
    await expect(
      updateArticleTranslationFromDraft(env, "missing", "hash", "time", translation),
    ).resolves.toEqual({ status: "notFound" });
    await expect(
      updateArticleTranslationFromDraft(env, article.id, "stale", article.updatedAt, translation),
    ).resolves.toEqual({ status: "stale" });
    const result = await updateArticleTranslationFromDraft(
      env,
      article.id,
      article.contentHash,
      article.updatedAt,
      translation,
    );
    expect(result).toMatchObject({
      status: "updated",
      article: { editions: { en: { title: "Edited" } } },
    });
  });
});

describe("article visibility and deletion", () => {
  it("withdraws only the expected version", async () => {
    const article = await createArticleFromDraft(env, draft);
    await expect(
      setArticleVisibility(env, article.id, article.contentHash, "stale", "private"),
    ).resolves.toBeUndefined();
    await expect(
      setArticleVisibility(env, article.id, article.contentHash, article.updatedAt, "private"),
    ).resolves.toMatchObject({ visibility: "private" });
  });

  it("deletes the expected version", async () => {
    const article = await createArticleFromDraft(env, draft);
    await expect(deleteArticle(env, article.id, article.contentHash, "stale")).resolves.toBe(false);
    await expect(
      deleteArticle(env, article.id, article.contentHash, article.updatedAt),
    ).resolves.toBe(true);
    await expect(getOwnerArticle(env, article.id)).resolves.toBeUndefined();
  });

  it("blocks every write but deletion after an interrupted deletion", async () => {
    const article = await createArticleFromDraft(env, draft);
    vi.spyOn(storage.bucket, "head").mockResolvedValue({ etag: "changed" });
    await expect(
      deleteArticle(env, article.id, article.contentHash, article.updatedAt),
    ).rejects.toThrow("changed before deleting");
    const hidden = await getOwnerArticle(env, article.id);
    if (!hidden) throw new Error("Expected the hidden article");
    expect(hidden.visibility).toBe("private");
    const expected = [article.id, hidden.contentHash, hidden.updatedAt] as const;
    await expect(updateArticleFromDraft(env, ...expected, draft)).resolves.toEqual({
      status: "stale",
    });
    await expect(
      updateArticleFromDocuments(env, ...expected, { zh: source("二") }),
    ).resolves.toEqual({ status: "stale" });
    await expect(
      updateArticleTranslationFromDraft(env, ...expected, {
        locale: "en",
        title: "T",
        summary: "S",
        body: "B",
      }),
    ).resolves.toEqual({ status: "stale" });
    await expect(setArticleVisibility(env, ...expected, "public")).resolves.toBeUndefined();
    vi.restoreAllMocks();
    await expect(deleteArticle(env, ...expected)).resolves.toBe(true);
  });
});

describe("owner listings", () => {
  it("lists owner articles and nested tags", async () => {
    const article = await createArticleFromDraft(env, draft);
    await createArticleFromDraft(env, { ...draft, tags: ["travel"] });
    const page = await listOwnerArticles(env, {
      visibility: undefined,
      tags: ["notes"],
      cursor: undefined,
      limit: 10,
    });
    expect(page.articles.map(({ id }) => id)).toEqual([article.id]);
    await expect(listOwnerTags(env, undefined)).resolves.toHaveLength(3);
    await expect(listOwnerTags(env, "Notes")).resolves.toEqual([
      { path: "notes/daily-life", count: 1 },
    ]);
  });
});

describe("search engine announcements", () => {
  it("submits every edition of a public article", async () => {
    const article = await createArticleFromDocuments(env, {
      zh: source("中文"),
      en: source("English"),
    });
    await Promise.all(actors.background);
    expect(submit).toHaveBeenCalledExactlyOnceWith(
      "https://api.indexnow.org/indexnow",
      expect.objectContaining({
        body: expect.stringContaining(
          JSON.stringify([
            `https://blog.kawa.ee/articles/${article.id}`,
            `https://blog.kawa.ee/articles/${article.id}?lang=en`,
          ]),
        ),
      }),
    );
  });

  it("keeps private and daily articles unannounced", async () => {
    await createArticleFromDraft(env, { ...draft, tags: ["Daily/life"] });
    const article = await createArticleFromDraft(env, draft);
    submit.mockClear();
    await setArticleVisibility(env, article.id, article.contentHash, article.updatedAt, "private");
    await Promise.all(actors.background);
    expect(submit).not.toHaveBeenCalled();
  });

  it("keeps the article when a submission is refused", async () => {
    submit.mockResolvedValue(new Response(null, { status: 429 }));
    const article = await createArticleFromDraft(env, draft);
    await expect(Promise.all(actors.background)).rejects.toThrow("IndexNow returned 429");
    await expect(getOwnerArticle(env, article.id)).resolves.toEqual(article);
  });
});
