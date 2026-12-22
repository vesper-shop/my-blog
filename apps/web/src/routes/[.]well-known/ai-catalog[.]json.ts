import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

import { mcpServerInfo } from "@/mcp/info";
import { siteName } from "@/shell/site";

export const Route = createFileRoute("/.well-known/ai-catalog.json")({
  server: {
    handlers: {
      GET: () =>
        Response.json(
          {
            specVersion: "0.9",
            entries: [
              {
                identifier: `urn:air:${new URL(env.SITE_URL).hostname}:${mcpServerInfo.name}:mcp`,
                displayName: siteName,
                type: "application/mcp-server-card+json",
                url: new URL("/api/mcp/server-card", env.SITE_URL).href,
              },
            ],
          },
          {
            headers: {
              "Access-Control-Allow-Origin": "*",
              "Cache-Control": "public, max-age=3600",
              "Content-Type": "application/ai-catalog+json",
            },
          },
        ),
      ANY: () => new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } }),
    },
  },
});
