import { markdownParser } from "@my-blog/content";
import rehypeCallouts from "rehype-callouts";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import remarkFlexibleMarkers from "remark-flexible-markers";
import remarkRehype from "remark-rehype";

import {
  compiledMarkdownSchema,
  type CompiledMarkdown,
  type DeferredEmbed,
  type MarkdownCache,
} from "../artifact";
import { headingAnchors, sourceAnchors } from "./anchors";
import { cachedCompiler, type CompilationInput } from "./cache";
import { markdownComments } from "./comments";
import { markdownEmoji } from "./emoji";
import { codeFences } from "./fences";
import { highlightCodeBlocks } from "./highlight";
import { markdownImages } from "./images";
import { sanitizeSchema } from "./sanitize";
import { tableWrappers } from "./tables";
import { markdownWikilinks } from "./wikilinks";

async function compile({
  markdown,
  enrich,
  sourceOffsets,
}: CompilationInput): Promise<CompiledMarkdown> {
  const deferredEmbeds: DeferredEmbed[] = [];
  const { markdownHighlighter } = await import("./highlighter");

  const processor = markdownParser()
    .use(headingAnchors)
    .use(remarkFlexibleMarkers)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    // Trust boundary: later stages emit markup the sanitizer would strip
    .use(rehypeSanitize, sanitizeSchema)
    .use(markdownComments)
    .use(rehypeCallouts, { theme: "obsidian", aliases: { question: ["qa"], info: ["notice"] } })
    .use(markdownWikilinks)
    .use(markdownImages)
    .use(rehypeKatex)
    .use(markdownEmoji)
    .use(codeFences, enrich ? deferredEmbeds : null)
    .use(tableWrappers);
  if (sourceOffsets) processor.use(sourceAnchors);
  processor.use(highlightCodeBlocks, await markdownHighlighter);

  const tree = await processor.run(processor.parse(markdown));
  return compiledMarkdownSchema.parse({ tree, deferredEmbeds });
}

const compileCached = cachedCompiler(compile);

export function compileMarkdown({
  cache,
  ...input
}: CompilationInput & { cache: MarkdownCache | null }): Promise<CompiledMarkdown> {
  return compileCached(input, cache);
}
