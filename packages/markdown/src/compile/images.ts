import type { Element, Root, RootContent } from "hast";
import type { Plugin } from "unified";
import { SKIP, visit } from "unist-util-visit";

import { momentAddress } from "../moment";

function standaloneImages(node: RootContent) {
  if (node.type !== "element" || node.tagName !== "p") return null;
  const images: Element[] = [];
  for (const child of node.children) {
    if (child.type === "text" && !child.value.trim()) continue;
    if (child.type === "element" && child.tagName === "br") continue;
    if (child.type !== "element" || child.tagName !== "img") return null;
    images.push(child);
  }
  return images.length ? images : null;
}

function imageFigure(image: Element): Element {
  const [alt = "", ...modifiers] = String(image.properties.alt ?? "").split("|");
  let blur = false;
  for (const modifier of modifiers.map((value) => value.trim().toLowerCase())) {
    const [width, height] = modifier.split("x");
    if (modifier === "blur") blur = true;
    else if (width && /^\d+$/u.test(width)) {
      image.properties.width = width;
      if (height && /^\d+$/u.test(height)) image.properties.height = height;
    }
  }
  image.properties.alt = alt.trim();
  const caption = image.properties.title || image.properties.alt;
  const figcaption: Element = {
    type: "element",
    tagName: "figcaption",
    properties: {},
    children: [{ type: "text", value: String(caption) }],
  };
  return {
    type: "element",
    tagName: "figure",
    properties: { className: ["markdown-figure"], dataBlur: blur },
    children: caption ? [image, figcaption] : [image],
  };
}

function groupImages<Node extends RootContent>(nodes: Node[]) {
  const grouped: (Node | Element)[] = [];
  let run: Element[] = [];
  const flush = () => {
    if (run.length)
      grouped.push({
        type: "element",
        tagName: "image-gallery",
        properties: {},
        children: run.map(imageFigure),
      });
    run = [];
  };
  for (const node of nodes) {
    const images = standaloneImages(node);
    if (images) run.push(...images);
    else if (!run.length || node.type !== "text" || node.value.trim()) {
      flush();
      grouped.push(node);
    }
  }
  flush();
  return grouped;
}

export const markdownImages: Plugin<[], Root> = () => (tree: Root) => {
  visit(tree, "element", (node) => {
    if (node.tagName !== "img") return;
    Object.assign(node.properties, {
      loading: "lazy",
      decoding: "async",
      referrerPolicy: "no-referrer",
    });
    const address = momentAddress(String(node.properties.src));
    if (address !== null) node.properties.src = `${address}/thumb`;
  });
  tree.children = groupImages(tree.children);
  visit(tree, "element", (node) => {
    if (node.tagName === "p" || node.tagName === "image-gallery") return SKIP;
    node.children = groupImages(node.children);
  });
};
