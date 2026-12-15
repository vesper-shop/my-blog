import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

import { listPublicArticleSummaries } from "@/articles";
import { interfaceLocales, localizedAlternates, localizedPath } from "@/i18n/registry";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const articles = await listPublicArticleSummaries(env);
        const pages = [
          {
            path: "/",
            languages: interfaceLocales.map(({ language }) => language),
            lastModified: articles.at(0)?.updatedAt,
          },
          ...articles.map((article) => ({
            path: `/articles/${article.id}`,
            languages: Object.keys(article.editions),
            lastModified: article.updatedAt,
          })),
        ];
        const entries = pages.flatMap(({ path, languages, lastModified }) => {
          const alternates = localizedAlternates(path, languages, env.SITE_URL).map(
            ({ hrefLang, href }) =>
              `<xhtml:link rel="alternate" hreflang="${hrefLang}" href="${href}"/>`,
          );
          return interfaceLocales
            .filter(({ language }) => languages.includes(language))
            .map(({ language }) =>
              [
                "<url>",
                `<loc>${new URL(localizedPath(path, language), env.SITE_URL).href}</loc>`,
                ...(lastModified
                  ? [`<lastmod>${new Date(lastModified).toISOString()}</lastmod>`]
                  : []),
                ...alternates,
                "</url>",
              ].join("\n"),
            );
        });
        return new Response(
          [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
            ...entries,
            "</urlset>",
            "",
          ].join("\n"),
          {
            headers: {
              "Cache-Control": "public, max-age=0, must-revalidate",
              "Content-Type": "application/xml; charset=utf-8",
            },
          },
        );
      },
      ANY: () => new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } }),
    },
  },
});
