import { articleLocaleSchema, type Article, type ArticleSummary } from "@my-blog/content";

import { localizedPath } from "@/i18n/registry";

import { discoverable } from "./persistence/query";

// Public by design: search engines read it back from `public/<key>.txt` to confirm the host.
const KEY = "95cb300e2d2af6379d4433211fe9d202";

export async function announceArticle(env: CloudflareEnv, article: Article | ArticleSummary) {
  const site = new URL(env.SITE_URL);
  if (site.protocol !== "https:" || article.visibility !== "public" || !discoverable(article.tags))
    return;
  const response = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: site.host,
      key: KEY,
      urlList: articleLocaleSchema.options
        .filter((locale) => article.editions[locale] !== undefined)
        .map((locale) => new URL(localizedPath(`/articles/${article.id}`, locale), site).href),
    }),
  });
  if (!response.ok) throw new Error(`IndexNow returned ${response.status}`);
}
