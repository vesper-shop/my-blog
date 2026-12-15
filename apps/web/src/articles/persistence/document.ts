import {
  articleLocaleSchema,
  type Article,
  type ArticleText,
  type ArticleSummary,
  readArticleDocument,
  resolveLocale,
} from "@my-blog/content";

import { readArticleCache, writeArticleCache } from "./cache";
import { authorized } from "./query";
import { articleObjectKey, articleSummary, type ArticleRow } from "./record";
import { findTranslations, listTranslations, readIndex } from "./store";
import type { Principal } from "@/auth/types";
import { requestCache } from "@/request";

export async function readArticle(env: CloudflareEnv, row: ArticleRow): Promise<Article> {
  const translations = (await findTranslations(env, row.id)).filter(
    (translation) => translation.sourceHash === row.contentHash,
  );
  const summary = articleSummary(row, translations);
  const entries = await Promise.all(
    Object.keys(summary.editions).map(async (locale): Promise<[string, ArticleText]> => [
      locale,
      await readArticleText(env, row, locale),
    ]),
  );
  const editions = Object.fromEntries(entries);
  const zh = editions.zh;
  if (!zh) throw new Error(`Canonical Chinese Markdown is missing for article ${row.id}`);
  return { ...summary, editions: { ...editions, zh } };
}

export async function readArticleText(
  env: CloudflareEnv,
  row: ArticleRow,
  locale: string,
): Promise<ArticleText> {
  if (row.visibility === "public") {
    const cached = await readArticleCache(env.KNOWLEDGE_CACHE, row.id, row.contentHash, locale);
    if (cached) return cached;
  }
  const object = await env.KNOWLEDGE_BUCKET.get(articleObjectKey(row.id, locale));
  if (!object) throw new Error(`Canonical ${locale} Markdown is missing for article ${row.id}`);
  if (object.customMetadata?.contentHash !== row.contentHash)
    throw new Error(`Article version changed while reading ${row.id}`);
  const document = readArticleDocument(await object.text());
  const articleText = {
    title: document.title,
    summary: document.summary,
    markdown: document.markdown,
  };
  if (row.visibility === "public") {
    await writeArticleCache(env.KNOWLEDGE_CACHE, row.id, row.contentHash, locale, articleText);
  }
  return articleText;
}

export async function localizeArticles(
  env: CloudflareEnv,
  summaries: ArticleSummary[],
  requestedLocale: string,
): Promise<ArticleSummary[]> {
  const locale = resolveLocale(articleLocaleSchema.options, requestedLocale);
  if ((locale !== "en" && locale !== "ja") || summaries.length === 0) return summaries;
  const ids = new Set(summaries.map(({ id }) => id));
  const translations = (await listTranslations(env, locale)).filter((translation) =>
    ids.has(translation.articleId),
  );
  const byId = new Map(translations.map((translation) => [translation.articleId, translation]));
  return summaries.map((article) => {
    const translation = byId.get(article.id);
    if (!translation || translation.sourceHash !== article.contentHash) return article;
    return {
      ...article,
      editions: {
        ...article.editions,
        [locale]: { title: translation.title, summary: translation.summary },
      },
    };
  });
}

export async function getArticleMetadata(env: CloudflareEnv, id: string) {
  const row = await getArticleRow(env, "anonymous", id);
  return row ? articleSummary(row, await findTranslations(env, row.id)) : null;
}

export async function getArticleEdition(
  env: CloudflareEnv,
  principal: Principal,
  id: string,
  requestedLocale: string,
) {
  const row = await getArticleRow(env, principal, id);
  if (!row) return null;
  const translations =
    requestedLocale === "zh"
      ? []
      : (await findTranslations(env, row.id)).filter(
          (translation) => translation.sourceHash === row.contentHash,
        );
  const article = articleSummary(row, translations);
  const locale = resolveLocale(Object.keys(article.editions), requestedLocale) ?? "zh";
  return { article, locale, text: await readArticleText(env, row, locale) };
}

export async function readArticleRow(env: CloudflareEnv, principal: Principal, value: string) {
  return (await readIndex(env)).articles.find(
    (row) => row.id === value && authorized(principal)(row),
  );
}

export const getArticleRow = requestCache(readArticleRow);

export async function getArticleById(env: CloudflareEnv, principal: Principal, id: string) {
  const row = await getArticleRow(env, principal, id);
  return row ? readArticle(env, row) : undefined;
}
