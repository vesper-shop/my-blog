import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

import { getArticleEdition, listPublicArticleSummaries } from "@/articles";
import { createLlmsFullText } from "@/discovery/publications";

export const Route = createFileRoute("/llms-full.txt")({
  server: {
    handlers: {
      GET: async () => {
        const summaries = await listPublicArticleSummaries(env);
        const editions = await Promise.all(
          summaries.map(({ id }) => getArticleEdition(env, "anonymous", id, "zh")),
        );
        const articles = editions
          .filter((edition) => edition !== null)
          .map(({ article, text }) => ({ id: article.id, markdown: text.markdown }));
        return new Response(createLlmsFullText(articles, new URL(env.SITE_URL)), {
          headers: {
            "Cache-Control": "no-store",
            "Content-Type": "text/plain; charset=utf-8",
            "X-Content-Type-Options": "nosniff",
          },
        });
      },
      ANY: () => new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } }),
    },
  },
});
