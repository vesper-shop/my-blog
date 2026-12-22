import { extractHeadings } from "@my-blog/content";
import type { Root } from "hast";
import type { Root as MarkdownRoot } from "mdast";
import type { Plugin } from "unified";
import { visit } from "unist-util-visit";

export const headingAnchors: Plugin<[], MarkdownRoot> = () => (tree: MarkdownRoot) => {
  const headings = extractHeadings(tree);
  let index = 0;
  visit(tree, "heading", (node) => {
    const heading = headings[index++];
    if (!heading) throw new Error("Heading anchor is missing");
    node.data = { ...node.data, hProperties: { ...node.data?.hProperties, id: heading.id } };
  });
};

export const sourceAnchors: Plugin<[], Root> = () => (tree: Root) => {
  for (const node of tree.children)
    if (node.type === "element" && node.position)
      node.properties.dataSourceOffset = node.position.start.offset;
};
