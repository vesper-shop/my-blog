# Architecture

One TanStack Start app runs as one Cloudflare Worker through Void (`voidPlugin()` beside the TanStack Start plugin). Generation/translation run locally. `packages/content` owns schemas and the shared Markdown parser; `packages/markdown` compiles and renders articles; `packages/ui` owns base components, icons and tokens. `markdown` depends on `content` and `ui`, which depend on neither each other nor web; packages take bindings as arguments and never import `cloudflare:*`. Web owns transports, operations and adapters, depending on shared packages.

ArticleWriter Durable Objects serialize mutations and rollback; only deletion markers are durable. R2 owns Markdown and the article index (`knowledge/index.json`); KV holds owner sessions and derived caches.

```mermaid
flowchart LR
  MCP[MCP Bearer key] --> Read[Read tools]
  Owner[Owner session] --> Write[ArticleWriter mutations]
  Read --> Index[R2 article index]
  Write --> Index
  Search[Keyword search] --> Index
  Index --> Summary[Browser summaries]
  Index --> Body[Version-checked KV / R2 bodies]
```

Social metadata uses anonymous authorization; images remain no-store. Lists read summaries; links prefetch only on intent. The owner signs in with my-auth (OpenID Connect with PKCE, public client `blog`); the callback accepts only the account whose `sub` equals `OWNER_ID` and stores a session id in KV; sessions memoize per request. Pages/APIs enforce authorization; browsers receive client IDs. Route loaders call server functions; locale and authorization keep pages dynamic. Client loader data stays fresh for a minute; Article data never refreshes in the background, so streamed embeds do not flash. The header follows the rendered route, not the pending location.

`packages/markdown` has three entry points, one per phase:

| Entry        | Runs in                  | Phase                                                                                               |
| ------------ | ------------------------ | --------------------------------------------------------------------------------------------------- |
| `./compiler` | Worker, editor preview   | Markdown → `CompiledMarkdown`: a plain HTML tree plus the list of cards still to resolve            |
| `./embeds`   | Worker, per request      | Card data → card markup; web fetches the data and checks authorization                              |
| `.`          | Server render and client | `CompiledMarkdown`, resolved cards and interface labels → React; cards stream, diagrams load lazily |

`src/compile/index.ts` lists the stages in order: parse, sanitize, prose dialect, block fences, highlighting. Source HTML ends at the sanitizer; later stages emit trusted markup. Compilation depends only on the Markdown and its two flags, so all interface languages share an artifact.

Public Markdown uses bounded LRU before KV. Concurrent misses share reads, compilation and writes; hits skip parsing, highlighting and KaTeX. Metadata deduplicates per request/principal. Authorization and provider cards remain request-scoped; private articles bypass artifact KV. Card providers declare URLs, parsing and caching; shared transport bounds time, size and redirects. Loaders stream compiled trees and pending provider cards; Mermaid, Vega and Canvas render in browsers. [Database](DATABASE.md) owns retention; [API](API.md) owns credentials.

The Worker entry (`src/server.ts`) serves cookieless `GET /` and `GET /articles/{id}` documents from the edge Cache API; a `?lang` document sets the language cookie, so it is rendered rather than stored. Keys add the resolved interface locale, the Worker version ID (cached HTML names hashed build assets) and an index version: the article count and latest `updatedAt`, because articles link their neighbours. Saves, visibility changes and deletions change the version, so withdrawn or deleted articles never match a cached document. Each request reads the index from R2 once. `public/_headers` marks hashed `/assets/*` immutable and caches `/fonts/*` for 30 days.

React stays the client runtime. A 2026-12-13 production measurement found the browser idle: no blocking time at 4× CPU, 15–50 ms of script on warm loads and at most about 180 ms on cold heavy articles, while LCP tracked the roughly 270 ms TTFB of reading the APAC R2 index from Europe. React DOM is about a quarter of the 250 KB gzip first-load JavaScript, so Astro, Svelte or Solid would save tens of milliseconds on cold visits only. Text-layout libraries such as Pretext and fast-justify do not apply: the app has no JS text-measurement loop, fast-justify does not support CJK, and Chinese prose justifies well with CSS. Latency work targets the R2 round trip first.
