# Deployment

apps/web/void.config.ts owns Worker bindings, assets and domains; Void generates the Cloudflare config, which stays out of Git. Local secrets live in apps/web/.env, the only local env file Void accepts; production secrets are set with `pnpm --filter @my-blog/web exec void secret put <NAME>`. On a new machine run `void connect --platform cloudflare` once.

SITE_URL defines the canonical origin. The owner signs in with my-auth at /api/auth/sign-in. The client is the `blog` row in my-auth's `oauthClient` table (public PKCE, skipConsent, redirect `https://blog.kawa.ee/api/auth/callback`); OWNER_ID in void.config.ts is the owner's my-auth user id. The site has no secrets.

Old hostnames knowledge.kawa.ee and knowledge.you-find.me are zone Single Redirect rules (301, path and query kept) to blog.kawa.ee, not Worker domains, so shared links keep resolving while the canonical origin and Open Graph URLs stay on SITE_URL. Workers Builds is connected to the `my-blog` Worker.

pnpm dev runs Vite with the Worker, Durable Objects and remote storage in workerd. pnpm preview serves the production build. `KNOWLEDGE_TEST=1` switches the config to an isolated test Worker with local storage persisted in apps/web/.void/test-state; browser tests build and preview with it and seed fixtures through the preview server's local explorer API. pnpm deploy runs `void deploy --platform cloudflare`.

Monitoring redacts query strings.

Before release, run check, test, build and relevant browser contracts. Durable Object exports declare current SQLite classes without migration tags. When the article index format changes, rewrite `knowledge/index.json` from the previous one and verify R2 hashes; rebuild incompatible stores instead of adding upgrade code. Preserve canonical content and shared resources. Rebuild R2 version metadata when replacing stored formats. After compiler or rendering dependency changes, delete only KNOWLEDGE_CACHE keys prefixed `compiled/`; the new Worker rebuilds them on reads. Preserve other KV keys and R2. Git and deployment require authorization. Verify ingestion, privacy and cleanup after rebuilding.
