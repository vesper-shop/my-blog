import handler from "@tanstack/react-start/server-entry";
import { env } from "cloudflare:workers";

import { withRequestScope } from "@/request";
import { readIndex } from "./articles/persistence/store";
import { resolveInterfaceI18n } from "./i18n/registry";
import { apiDocumentationUrl } from "./shell/site";

export { ArticleWriter } from "./articles/writer";

const discoveryLinks = [
  '</.well-known/api-catalog>; rel="api-catalog"',
  '</api/openapi.json>; rel="service-desc"; type="application/vnd.oai.openapi+json"',
  `<${apiDocumentationUrl}>; rel="service-doc"; type="text/html"`,
  '</.well-known/ai-catalog.json>; rel="ai-catalog"',
  '</llms.txt>; rel="describedby"; type="text/plain"',
].join(", ");

async function render(request: Request, url: URL) {
  const rendered = await handler.fetch(request);
  const response = new Response(rendered.body, rendered);
  if (
    !response.headers.has("cache-control") &&
    response.headers.get("content-type")?.startsWith("text/html")
  )
    response.headers.set(
      "Cache-Control",
      "private, no-cache, no-store, max-age=0, must-revalidate",
    );
  if (url.pathname === "/") response.headers.set("Link", discoveryLinks);
  if (url.hostname === "localhost")
    response.headers.set("Referrer-Policy", "no-referrer-when-downgrade");
  return response;
}

async function serve(request: Request, ctx: ExecutionContext) {
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/__void/ready")
    return Response.json(
      { ready: true, versionId: env.CF_VERSION_METADATA.id },
      { headers: { "cache-control": "no-store" } },
    );
  const articleId = url.pathname.startsWith("/articles/")
    ? url.pathname.slice("/articles/".length)
    : null;
  if (
    request.method !== "GET" ||
    request.headers.has("cookie") ||
    (url.pathname !== "/" && (articleId === null || articleId === "" || articleId.includes("/")))
  )
    return render(request, url);
  const accept = request.headers.get("accept");
  if (accept !== null && accept.includes("text/markdown")) {
    const markdown = new URL(url);
    markdown.pathname = articleId === null ? "/llms.txt" : `${url.pathname}.md`;
    const response = await render(new Request(markdown, request), markdown);
    if (articleId === null) {
      response.headers.set("Content-Type", "text/markdown; charset=utf-8");
      response.headers.set("Vary", "Accept");
      response.headers.set("Link", discoveryLinks);
    }
    return response;
  }
  const { articles } = await readIndex(env);
  if (
    articleId !== null &&
    !articles.some((row) => row.id === articleId && row.visibility === "public")
  )
    return render(request, url);
  const version = `${articles.length}-${articles.reduce((latest, row) => (row.updatedAt > latest ? row.updatedAt : latest), "")}`;
  const locale = resolveInterfaceI18n(undefined, request.headers.get("accept-language")).code;
  const key = new URL(url);
  key.searchParams.set("__version", version);
  key.searchParams.set("__deployment", env.CF_VERSION_METADATA.id);
  key.searchParams.set("__locale", locale);
  const pages = await caches.open("pages");
  const cached = await pages.match(key);
  if (cached) {
    const hit = new Response(cached.body, cached);
    hit.headers.set("Cache-Control", "private, no-cache");
    hit.headers.set("Vary", "Accept");
    return hit;
  }
  const response = await render(request, url);
  if (response.status !== 200 || response.headers.has("set-cookie")) return response;
  const stored = new Response(response.clone().body, response);
  stored.headers.set("Cache-Control", "public, max-age=86400");
  ctx.waitUntil(pages.put(key, stored));
  response.headers.set("Cache-Control", "private, no-cache");
  response.headers.set("Vary", "Accept");
  return response;
}

export default {
  fetch: (request, _env, ctx) => withRequestScope(() => serve(request, ctx)),
} satisfies ExportedHandler<CloudflareEnv>;
