import { MarkdownEmbedError, parseMarkdownEmbed, type MarkdownEmbed } from "@my-blog/content";
import type { Element, Root } from "hast";
import { toString } from "hast-util-to-string";
import type { Plugin } from "unified";
import { SKIP, visit } from "unist-util-visit";

import { deferredEmbedSchema, type DeferredEmbed } from "../artifact";
import { renderMarkdownEmbed } from "../embeds";

const structuredLanguages = ["mermaid", "vega", "vega-lite", "json-canvas"];

const invalidEmbed = (language: string, message: string, source: Element): Element => ({
  type: "element",
  tagName: "section",
  properties: { className: ["markdown-block-error"] },
  children: [
    {
      type: "element",
      tagName: "p",
      properties: { role: "alert" },
      children: [{ type: "text", value: `${language}: ${message}` }],
    },
    source,
  ],
});

export const codeFences: Plugin<[DeferredEmbed[] | null], Root> = (deferred) => (tree: Root) => {
  visit(tree, "element", (node, index, parent) => {
    if (!parent || index === undefined || node.tagName !== "pre") return;
    const code = node.children.at(0);
    if (code?.type !== "element" || code.tagName !== "code") return;
    const classes = Array.isArray(code.properties.className)
      ? code.properties.className.map(String)
      : [];
    const language = classes
      .find((value) => value.startsWith("language-"))
      ?.slice("language-".length)
      .toLowerCase();
    if (!language) return;
    if (structuredLanguages.includes(language)) {
      parent.children[index] = {
        type: "element",
        tagName: "structured-block",
        properties: { language, source: toString(code) },
        children: [],
      };
      return SKIP;
    }
    if (!language.startsWith("embed:")) return;
    let embed: MarkdownEmbed | undefined;
    try {
      embed = parseMarkdownEmbed(language, toString(code).replace(/\n$/u, ""));
    } catch (error) {
      if (!(error instanceof MarkdownEmbedError)) throw error;
      parent.children[index] = invalidEmbed(language, error.message, node);
      return SKIP;
    }
    if (!embed) return SKIP;
    const card = deferredEmbedSchema.safeParse(embed);
    if (deferred && card.success) {
      parent.children[index] = {
        type: "element",
        tagName: "deferred-embed",
        properties: { embedIndex: deferred.length },
        children: [],
      };
      deferred.push(card.data);
    } else parent.children[index] = renderMarkdownEmbed(embed);
    return SKIP;
  });
};
