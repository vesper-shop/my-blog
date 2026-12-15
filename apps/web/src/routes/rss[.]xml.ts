import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

import { listPublicArticleSummaries } from "@/articles";
import { createRssFeed } from "@/discovery/publications";
import { interfaceLocales } from "@/i18n/registry";

export const Route = createFileRoute("/rss.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const requested = new URL(request.url).searchParams.get("lang");
        const language = requested === null ? "zh" : requested;
        const locale = interfaceLocales.find((entry) => entry.language === language);
        if (locale === undefined) {
          return new Response("lang must be zh, en or ja", { status: 400 });
        }
        const origin = new URL(env.SITE_URL);
        const articles = await listPublicArticleSummaries(env);
        return new Response(createRssFeed(articles, origin, locale), {
          headers: {
            "Cache-Control": "no-store",
            "Content-Type": "application/rss+xml; charset=utf-8",
            "X-Content-Type-Options": "nosniff",
          },
        });
      },
      ANY: () => new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } }),
    },
  },
});
