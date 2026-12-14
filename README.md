<div align="center">
  <h1>my knowledge</h1>
  <p>A quiet blog built around finished writing.</p>
  <p><a href="https://knowledge.kawa.ee">knowledge.kawa.ee</a></p>
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screenshot-dark.jpg">
  <img src="docs/assets/screenshot-light.jpg" alt="The my knowledge archive: a list of articles by date">
</picture>

## Features

- **Focused reading** — narrow pages, shareable links, light and dark themes
- **Expressive Markdown** — math, footnotes, diagrams, repository cards and media
- **Multilingual** — Chinese, with optional English and Japanese editions
- **Open API and MCP** — `https://knowledge.kawa.ee/api/mcp`, signed in through Vesper

## Develop

```sh
pnpm install
echo 'VESPER_TOKEN=<token>' > apps/web/.env
pnpm dev
```

TanStack Start on Cloudflare Workers through Void, with R2 and KV · [Documentation](docs/README.md)

Apache-2.0 · Part of [Vesper](https://github.com/vesper-shop)
