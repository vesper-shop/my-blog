import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

function methodNotAllowed() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}

export const Route = createFileRoute("/api/mcp")({
  server: {
    handlers: {
      POST: async ({ request }) => (await import("@/mcp/server")).handleMcp(env, request),
      ANY: methodNotAllowed,
    },
  },
});
