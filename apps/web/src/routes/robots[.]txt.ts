import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: () =>
        new Response(
          [
            "User-agent: *",
            "Allow: /",
            "Allow: /api/openapi.json",
            "Allow: /api/mcp/server-card",
            "Disallow: /api/",
            "Disallow: /articles/new",
            "Content-Signal: search=yes, ai-input=yes",
            "",
            `Sitemap: ${new URL("/sitemap.xml", env.SITE_URL).href}`,
            "",
          ].join("\n"),
          {
            headers: {
              "Cache-Control": "public, max-age=0, must-revalidate",
              "Content-Type": "text/plain",
            },
          },
        ),
      ANY: () => new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } }),
    },
  },
});
