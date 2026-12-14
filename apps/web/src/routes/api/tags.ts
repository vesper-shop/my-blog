import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { tagSchema } from "@my-blog/content";
import { z } from "zod";

import { listOwnerTags } from "@/articles/service";
import { isOwnerRequest, unauthorizedResponse } from "@/auth/owner";

const tagQuerySchema = z.object({ parent: tagSchema.optional() });

async function listTags({ request }: { request: Request }) {
  if (!(await isOwnerRequest(request))) {
    return unauthorizedResponse();
  }
  const query = tagQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams.entries()),
  );
  if (!query.success) return Response.json({ error: "Invalid tag query" }, { status: 422 });
  return Response.json({ tags: await listOwnerTags(env, query.data.parent) });
}

export const Route = createFileRoute("/api/tags")({
  server: {
    handlers: {
      GET: listTags,
      ANY: () => new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } }),
    },
  },
});
