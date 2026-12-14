import type { Root } from "hast";
import type { Root as MarkdownRoot } from "mdast";
import rehypeCallouts from "rehype-callouts";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import { toString } from "hast-util-to-string";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkFlexibleMarkers from "remark-flexible-markers";
import remarkRehype from "remark-rehype";
import { LRUCache } from "lru-cache";
import type { Plugin } from "unified";
import { SKIP, visit } from "unist-util-visit";
import type { HighlighterCore } from "@shikijs/core";

import {
  extractHeadings,
  markdownParser,
  MarkdownEmbedError,
  parseMarkdownEmbed,
  sha256Hex,
  type MarkdownEmbed,
} from "@my-blog/content";

import {
  compiledMarkdownSchema,
  type CompiledMarkdown,
  type DeferredEmbed,
  type MarkdownCache,
} from "./markdown-artifact";
import { markdownComments } from "./markdown-comments";
import { markdownEmoji } from "./markdown-emoji";
import { renderMarkdownEmbed } from "./markdown-embeds";
import { markdownImages } from "./markdown-images";
import { markdownWikilinks } from "./markdown-wikilinks";
import type { StructuredBlockLabels, StructuredBlockProps } from "./structured-block.types";

const sanitizerTags = defaultSchema.tagNames;
if (!sanitizerTags) throw new Error("Sanitizer tag names are missing");
const sanitizerAttributes = defaultSchema.attributes;
if (!sanitizerAttributes) throw new Error("Sanitizer attributes are missing");
const sanitizerDivAttributes = sanitizerAttributes.div;
if (!sanitizerDivAttributes) throw new Error("Sanitizer div attributes are missing");
const articleSchema = {
  ...defaultSchema,
  tagNames: [...sanitizerTags, "mark"],
  attributes: {
    ...defaultSchema.attributes,
    details: ["open"],
    div: [...sanitizerDivAttributes, ["className", /^(?:math|katex)/u]],
    span: [["className", /^(?:math|katex)/u], "ariaHidden"],
    mark: [["className", /^flexible-marker/u]],
  },
};

const structuredBlocks: Plugin<[StructuredBlockLabels, DeferredEmbed[]?], Root> =
  (labels, embeds) => (tree: Root) => {
    visit(tree, "element", (node, index, parent) => {
      if (!parent || index === undefined || node.tagName !== "pre") return;
      const code = node.children.at(0);
      if (code?.type !== "element" || code.tagName !== "code") return;
      const classes = Array.isArray(code.properties.className)
        ? code.properties.className.map(String)
        : [];
      const languageClass = classes.find((value) => value.startsWith("language-"));
      const language = languageClass?.slice("language-".length).toLowerCase();
      if (language?.startsWith("embed:")) {
        const source = toString(code);
        let embed: MarkdownEmbed | undefined;
        try {
          embed = parseMarkdownEmbed(language, source.replace(/\n$/u, ""));
        } catch (error) {
          if (!(error instanceof MarkdownEmbedError)) throw error;
          parent.children[index] = {
            type: "element",
            tagName: "section",
            properties: { className: ["markdown-block-error"] },
            children: [
              {
                type: "element",
                tagName: "p",
                properties: { role: "alert" },
                children: [{ type: "text", value: `${language}: ${error.message}` }],
              },
              node,
            ],
          };
          return SKIP;
        }
        if (embed) {
          if (
            embeds &&
            (embed.kind === "link" ||
              embed.kind === "github" ||
              embed.kind === "twitter" ||
              embed.kind === "telegram" ||
              embed.kind === "stock" ||
              embed.kind === "articleList")
          ) {
            parent.children[index] = {
              type: "element",
              tagName: "deferred-embed",
              properties: { embedIndex: embeds.length },
              children: [],
            };
            embeds.push(embed);
          } else parent.children[index] = renderMarkdownEmbed(embed);
        }
        return SKIP;
      }
      if (
        language !== "mermaid" &&
        language !== "vega" &&
        language !== "vega-lite" &&
        language !== "json-canvas"
      )
        return;
      const source = toString(code);
      let properties: StructuredBlockProps;
      if (language === "mermaid") {
        properties = {
          language,
          source,
          diagram: labels.diagram,
          renderingDiagram: labels.renderingDiagram,
        };
      } else if (language === "vega" || language === "vega-lite") {
        properties = {
          language,
          source,
          chart: labels.chart,
        };
      } else {
        properties = {
          language,
          source,
          canvas: labels.canvas,
          canvasRelationships: labels.canvasRelationships,
          canvasViewport: labels.canvasViewport,
          spatialView: labels.spatialView,
        };
      }
      parent.children[index] = {
        type: "element",
        tagName: "structured-block",
        properties,
        children: [],
      };
      return SKIP;
    });
  };

const highlightCodeBlocks: Plugin<[HighlighterCore], Root> = (highlighter) => (tree: Root) => {
  const languages = highlighter.getLoadedLanguages();
  visit(tree, "element", (node, index, parent) => {
    if (!parent || index === undefined || node.tagName !== "pre") return;
    const code = node.children.at(0);
    if (code?.type !== "element" || code.tagName !== "code") return;
    const classes = Array.isArray(code.properties.className)
      ? code.properties.className.map(String)
      : [];
    const language = classes
      .find((value) => value.startsWith("language-"))
      ?.slice("language-".length);
    if (!language || !languages.includes(language)) return;
    const highlighted = highlighter.codeToHast(toString(code).replace(/\n$/u, ""), {
      lang: language,
      defaultColor: false,
      themes: { light: "github-light", dark: "github-dark" },
      transformers: [
        {
          pre(highlighted) {
            highlighted.properties.dataLanguage = language;
          },
        },
      ],
    });
    const pre = highlighted.children.at(0);
    if (pre?.type !== "element" || pre.tagName !== "pre")
      throw new Error("Highlighted code block is missing");
    parent.children[index] = pre;
    return SKIP;
  });
};

const headingAnchors: Plugin<[], MarkdownRoot> = () => (tree: MarkdownRoot) => {
  const headings = extractHeadings(tree);
  let index = 0;
  visit(tree, "heading", (node) => {
    const heading = headings[index++];
    if (!heading) throw new Error("Heading anchor is missing");
    node.data = { ...node.data, hProperties: { ...node.data?.hProperties, id: heading.id } };
  });
};

const tableWrappers: Plugin<[], Root> = () => (tree: Root) => {
  visit(tree, "element", (node, index, parent) => {
    if (!parent || index === undefined || node.tagName !== "table") return;
    parent.children[index] = {
      type: "element",
      tagName: "div",
      properties: { className: ["markdown-table-scroll"], tabIndex: 0 },
      children: [node],
    };
    return SKIP;
  });
};

const sourceAnchors: Plugin<[], Root> = () => (tree: Root) => {
  for (const node of tree.children)
    if (node.type === "element" && node.position)
      node.properties.dataSourceOffset = node.position.start.offset;
};

async function compileTree({
  labels,
  markdown,
  enrich,
  sourceOffsets,
}: CompilationInput): Promise<CompiledMarkdown> {
  const deferredEmbeds: DeferredEmbed[] = [];
  const processor = markdownParser()
    .use(headingAnchors)
    .use(remarkFlexibleMarkers)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    // IDs come from the heading compiler and remark's prefixed footnotes, not source HTML.
    .use(rehypeSanitize, { ...articleSchema, clobberPrefix: "" })
    .use(markdownComments)
    .use(rehypeCallouts, { theme: "obsidian", aliases: { question: ["qa"], info: ["notice"] } })
    .use(markdownWikilinks)
    .use(markdownImages)
    .use(rehypeKatex)
    .use(markdownEmoji)
    .use(structuredBlocks, labels, enrich ? deferredEmbeds : undefined)
    .use(tableWrappers);
  if (sourceOffsets) processor.use(sourceAnchors);

  const { markdownHighlighter } = await import("./markdown-highlighter");
  processor.use(highlightCodeBlocks, await markdownHighlighter);

  const tree = await processor.run(processor.parse(markdown));
  return compiledMarkdownSchema.parse({ tree, deferredEmbeds });
}

type CompilationInput = {
  labels: StructuredBlockLabels;
  markdown: string;
  enrich: boolean;
  sourceOffsets: boolean;
};

const privateCompilations = {};
const compilations = new WeakMap<object, LRUCache<string, CompiledMarkdown, CompilationInput>>();

export async function compileMarkdown({
  labels,
  markdown,
  enrich,
  sourceOffsets,
  cache,
}: CompilationInput & { cache?: MarkdownCache | null }): Promise<CompiledMarkdown> {
  const scope = cache ?? privateCompilations;
  let memory = compilations.get(scope);
  if (!memory) {
    memory = new LRUCache<string, CompiledMarkdown, CompilationInput>({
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
        let key: string | undefined;
        if (cache) {
          key = `compiled/${await sha256Hex(input)}.json`;
          const stored = await cache.get(key);
          if (stored !== null) return compiledMarkdownSchema.parse(JSON.parse(stored));
        }
        const compiled = await compileTree(context);
        if (cache && key) {
          const artifact = JSON.stringify(compiled);
          if (new TextEncoder().encode(artifact).byteLength <= 20 * 1024 * 1024)
            await cache.put(key, artifact, { expirationTtl: 86_400 });
        }
        return compiled;
      },
    });
    compilations.set(scope, memory);
  }
  return memory.forceFetch(JSON.stringify([markdown, labels, enrich, sourceOffsets]), {
    context: { labels, markdown, enrich, sourceOffsets },
  });
}
