import type { Root, RootContent } from "hast";
import type { Plugin } from "unified";
import { visit } from "unist-util-visit";

const comment = /%%[\s\S]*?%%/gu;

const blank = (node: RootContent) =>
  node.type === "element" &&
  node.tagName === "p" &&
  node.children.every((child) => child.type === "text" && !child.value.trim());

export const markdownComments: Plugin<[], Root> = () => (tree: Root) => {
  visit(tree, "text", (node, _, parent) => {
    if (parent?.type !== "element" || parent.tagName !== "code")
      node.value = node.value.replace(comment, "");
  });
  tree.children = tree.children.filter((node) => !blank(node));
  visit(tree, "element", (node) => {
    node.children = node.children.filter((child) => !blank(child));
  });
};
