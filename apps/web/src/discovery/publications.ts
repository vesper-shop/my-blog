import type { ArticleLocale, ArticleSummary } from "@my-blog/content";

import { localizedPath } from "@/i18n/registry";
import { siteDescription, siteName } from "@/shell/site";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function createRssFeed(
  articles: readonly ArticleSummary[],
  origin: URL,
  locale: { code: string; language: ArticleLocale },
): string {
  const feedUrl = new URL(localizedPath("/rss.xml", locale.language), origin).href;
  const homeUrl = new URL("/", origin).href;
  const visibleArticles = articles.filter((article) => article.visibility === "public");
  const lastBuildDate = visibleArticles.at(0)?.updatedAt;
  const items = visibleArticles
    .map((article) => {
      const articlePath = `/articles/${article.id}`;
      const articleUrl = new URL(articlePath, origin).href;
      const readUrl = new URL(localizedPath(articlePath, locale.language), origin).href;
      const translation = article.editions[locale.language];
      const edition = translation === undefined ? article.editions.zh : translation;
      return [
        "    <item>",
        `      <title>${escapeXml(edition.title)}</title>`,
        `      <description>${escapeXml(edition.summary)}</description>`,
        `      <link>${escapeXml(readUrl)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(articleUrl)}</guid>`,
        `      <pubDate>${new Date(article.createdAt).toUTCString()}</pubDate>`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${escapeXml(siteName)}</title>`,
    `    <description>${escapeXml(siteDescription)}</description>`,
    `    <link>${escapeXml(homeUrl)}</link>`,
    `    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml"/>`,
    `    <language>${escapeXml(locale.code)}</language>`,
    ...(lastBuildDate
      ? [`    <lastBuildDate>${new Date(lastBuildDate).toUTCString()}</lastBuildDate>`]
      : []),
    ...(items ? [items] : []),
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}

export function createLlmsText(articles: readonly ArticleSummary[], origin: URL): string {
  const links = articles
    .filter((article) => article.visibility === "public")
    .map((article) => {
      const articleUrl = new URL(`/articles/${article.id}.md`, origin).href;
      const title = article.editions.zh.title
        .replaceAll(/\s+/gu, " ")
        .trim()
        .replaceAll("\\", "\\\\")
        .replaceAll("[", "\\[")
        .replaceAll("]", "\\]");
      const summary = article.editions.zh.summary.replaceAll(/\s+/gu, " ").trim();
      return `- [${title}](${articleUrl}): ${summary}`;
    });

  return [
    `# ${siteName}`,
    "",
    `> ${siteDescription}`,
    "",
    "Every public article is listed below as Markdown. Remove `.md` for the canonical page; add `?lang=en` or `?lang=ja` for a translation. Chinese is the primary edition.",
    `All articles in one file: ${new URL("/llms-full.txt", origin).href}.`,
    `An RSS feed of recent articles is available at ${new URL("/rss.xml", origin).href}.`,
    "",
    "## API",
    "",
    `- [REST API](${new URL("/api/openapi.json", origin).href}): ${new URL("/api", origin).href} for articles (list, search, read, write) and tags. Every route requires \`Authorization: Bearer <access token>\` issued by auth.yiming1234.cn or the owner session.`,
    `- [MCP](${new URL("/api/mcp", origin).href}): Stateless MCP endpoint with the same Bearer key.`,
    "",
    "## Articles",
    "",
    ...(links.length > 0 ? links : ["No public articles are available."]),
    "",
  ].join("\n");
}

export function createLlmsFullText(
  articles: readonly { id: string; markdown: string }[],
  origin: URL,
): string {
  return [
    `# ${siteName}\n\n> ${siteDescription}\n`,
    ...articles.map(
      ({ id, markdown }) => `Source: ${new URL(`/articles/${id}`, origin).href}\n\n${markdown}`,
    ),
  ].join("\n");
}
