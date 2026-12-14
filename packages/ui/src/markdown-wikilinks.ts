import type { ElementContent, Root } from "hast";
import type { Plugin } from "unified";
import { createSlug } from "@my-blog/content";
import { SKIP, visit } from "unist-util-visit";

const pattern = /\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/gu;

function wikilink([, target = "", label]: RegExpMatchArray): ElementContent[] {
  const [id = "", heading = ""] = target.split("#", 2).map((value) => value.trim());
  const anchor = /[\p{L}\p{N}]/u.test(heading) ? `#${createSlug(heading)}` : "";
  if (!id && !anchor) return [];
  const path = id ? `/articles/${encodeURIComponent(id)}` : "";
  return [
    {
      type: "element",
      tagName: "a",
      properties: { href: `${path}${anchor}` },
      children: [{ type: "text", value: label?.trim() || (id ? target.trim() : heading) }],
    },
  ];
}

export const markdownWikilinks: Plugin<[], Root> = () => (tree: Root) => {
  visit(tree, "element", (node) => {
    if (node.tagName === "code" || node.tagName === "pre" || node.tagName === "a") return SKIP;
    node.children = node.children.flatMap((child): ElementContent[] => {
      if (child.type !== "text" || !child.value) return [child];
      const parts: ElementContent[] = [];
      let offset = 0;
      for (const match of child.value.matchAll(pattern)) {
        if (match.index > offset)
          parts.push({ type: "text", value: child.value.slice(offset, match.index) });
        parts.push(...wikilink(match));
        offset = match.index + match[0].length;
      }
      if (offset === 0) return [child];
      if (offset < child.value.length)
        parts.push({ type: "text", value: child.value.slice(offset) });
      return parts;
    });
  });
};
