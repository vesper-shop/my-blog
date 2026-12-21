import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

import { getArticleEdition } from "@/articles";
import { localizedPath } from "@/i18n/registry";

export const Route = createFileRoute("/articles/{$id}.md")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const requested = new URL(request.url).searchParams.get("lang");
        const edition = await getArticleEdition(
          env,
          "anonymous",
          params.id,
          requested === null ? "zh" : requested,
        );
        if (!edition) return new Response("Article not found", { status: 404 });
        const language = edition.locale === "en" || edition.locale === "ja" ? edition.locale : "zh";
        const page = new URL(localizedPath(`/articles/${params.id}`, language), env.SITE_URL);
        return new Response(edition.text.markdown, {
          headers: {
            "Cache-Control": "no-store",
            "Content-Language": language,
            "Content-Type": "text/markdown; charset=utf-8",
            Link: `<${page.href}>; rel="canonical"`,
            Vary: "Accept",
            "X-Content-Type-Options": "nosniff",
          },
        });
      },
      ANY: () => new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } }),
    },
  },
});
