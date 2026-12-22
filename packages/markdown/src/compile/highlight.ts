import type { HighlighterCore } from "@shikijs/core";
import type { Root } from "hast";
import { toString } from "hast-util-to-string";
import type { Plugin } from "unified";
import { SKIP, visit } from "unist-util-visit";

export const highlightCodeBlocks: Plugin<[HighlighterCore], Root> =
  (highlighter) => (tree: Root) => {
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
