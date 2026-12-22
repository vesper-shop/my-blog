import type { Root } from "hast";
import type { Plugin } from "unified";
import { SKIP, visit } from "unist-util-visit";

export const tableWrappers: Plugin<[], Root> = () => (tree: Root) => {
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
