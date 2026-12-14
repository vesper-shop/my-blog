import type { ArticleWriter } from "./articles/writer";

declare global {
  interface CloudflareEnv {
    ARTICLE_WRITER: DurableObjectNamespace<ArticleWriter>;
    ASSETS: Fetcher;
    CF_VERSION_METADATA: WorkerVersionMetadata;
    KNOWLEDGE_BUCKET: R2Bucket;
    KNOWLEDGE_CACHE: KVNamespace;
    SITE_URL: string;
    OWNER_ID: string;
  }

  namespace Cloudflare {
    interface Env extends CloudflareEnv {}
  }
}

export {};
