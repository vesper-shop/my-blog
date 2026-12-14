import { defineConfig } from "void/config";

const test = process.env.KNOWLEDGE_TEST === "1";

export default defineConfig({
  inference: {
    appType: "framework",
    build: "pnpm run build",
  },
  worker: {
    compatibility_date: "2026-08-16",
    compatibility_flags: ["nodejs_compat", "global_fetch_strictly_public"],
    vars: {
      SITE_URL: test ? "http://127.0.0.1:8787" : "https://blog.kawa.ee",
      OWNER_ID: "H28WOLHjZncQc43RDsdqapZN1CuP5war",
    },
  },
  cloudflare: {
    name: test ? "my-blog-test" : "my-blog",
    main: "./src/server.ts",
    workers_dev: false,
    preview_urls: false,
    routes: test ? [] : [{ pattern: "blog.kawa.ee", custom_domain: true }],
    assets: { binding: "ASSETS" },
    version_metadata: { binding: "CF_VERSION_METADATA" },
    r2_buckets: [
      {
        binding: "KNOWLEDGE_BUCKET",
        bucket_name: test ? "my-blog-test" : "cherry-studio",
        remote: !test,
      },
    ],
    kv_namespaces: [
      {
        binding: "KNOWLEDGE_CACHE",
        id: test ? "00000000000000000000000000000001" : "dc4f4d89276e40d2a82479cfc7867b5d",
        remote: !test,
      },
    ],
    durable_objects: { bindings: [{ name: "ARTICLE_WRITER", class_name: "ArticleWriter" }] },
    exports: { ArticleWriter: { type: "durable-object", storage: "sqlite" } },
    observability: {
      redact_query_string: true,
      logs: { enabled: true, invocation_logs: true },
      traces: { enabled: true },
      issues: { enabled: true },
    },
  },
});
