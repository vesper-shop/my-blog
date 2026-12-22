import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

import { mcpServerInfo } from "@/mcp/info";
import { siteName, siteRepository } from "@/shell/site";

export const Route = createFileRoute("/api/mcp_/server-card")({
  server: {
    handlers: {
      GET: () =>
        Response.json(
          {
            $schema: "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
            name: `ee.kawa.blog/${mcpServerInfo.name}`,
            version: mcpServerInfo.version,
            title: siteName,
            description: "Read, search and manage blog articles. Only the site owner can sign in.",
            websiteUrl: env.SITE_URL,
            repository: { url: siteRepository, source: "github" },
            remotes: [{ type: "streamable-http", url: new URL("/api/mcp", env.SITE_URL).href }],
          },
          {
            headers: {
              "Access-Control-Allow-Origin": "*",
              "Cache-Control": "public, max-age=3600",
              "Content-Type": "application/mcp-server-card+json",
            },
          },
        ),
      ANY: () => new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } }),
    },
  },
});
