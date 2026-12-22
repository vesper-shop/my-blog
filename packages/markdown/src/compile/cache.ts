import { sha256Hex } from "@my-blog/content";
import { LRUCache } from "lru-cache";

import { compiledMarkdownSchema, type CompiledMarkdown, type MarkdownCache } from "../artifact";

export type CompilationInput = {
  markdown: string;
  enrich: boolean;
  sourceOffsets: boolean;
};
type Compile = (input: CompilationInput) => Promise<CompiledMarkdown>;

const withoutStore = {};

export function cachedCompiler(compile: Compile) {
  const memories = new WeakMap<object, LRUCache<string, CompiledMarkdown, CompilationInput>>();

  function createMemory(store: MarkdownCache | null) {
    return new LRUCache<string, CompiledMarkdown, CompilationInput>({
      max: 16,
      maxSize: 8 * 1024 * 1024,
      maxEntrySize: 524_288,
      ttl: 30_000,
      ttlResolution: 0,
      perf: { now: () => Date.now() },
      ignoreFetchAbort: true,
      sizeCalculation: (compiled, key) =>
        key.length > 131_072 ? 524_289 : key.length + JSON.stringify(compiled).length,
      fetchMethod: async (input, _previous, { context }) => {
        if (!store) return compile(context);
        const key = `compiled/${await sha256Hex(input)}.json`;
        const stored = await store.get(key);
        if (stored !== null) return compiledMarkdownSchema.parse(JSON.parse(stored));
        const compiled = await compile(context);
        const artifact = JSON.stringify(compiled);
        if (new TextEncoder().encode(artifact).byteLength <= 20 * 1024 * 1024)
          await store.put(key, artifact, { expirationTtl: 86_400 });
        return compiled;
      },
    });
  }

  return (input: CompilationInput, store: MarkdownCache | null) => {
    const scope = store === null ? withoutStore : store;
    let memory = memories.get(scope);
    if (!memory) {
      memory = createMemory(store);
      memories.set(scope, memory);
    }
    return memory.forceFetch(JSON.stringify([input.markdown, input.enrich, input.sourceOffsets]), {
      context: input,
    });
  };
}
