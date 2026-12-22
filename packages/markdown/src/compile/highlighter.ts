import { createHighlighterCore } from "@shikijs/core";
import { createJavaScriptRegexEngine } from "@shikijs/engine-javascript";

import css from "@shikijs/langs/css";
import html from "@shikijs/langs/html";
import javascript from "@shikijs/langs/javascript";
import json from "@shikijs/langs/json";
import jsx from "@shikijs/langs/jsx";
import markdown from "@shikijs/langs/markdown";
import shellscript from "@shikijs/langs/shellscript";
import sql from "@shikijs/langs/sql";
import svelte from "@shikijs/langs/svelte";
import tsx from "@shikijs/langs/tsx";
import typescript from "@shikijs/langs/typescript";
import vue from "@shikijs/langs/vue";
import yaml from "@shikijs/langs/yaml";
import githubDark from "@shikijs/themes/github-dark";
import githubLight from "@shikijs/themes/github-light";

export const markdownHighlighter = createHighlighterCore({
  langs: [
    css,
    html,
    javascript,
    json,
    jsx,
    markdown,
    shellscript,
    sql,
    svelte,
    tsx,
    typescript,
    vue,
    yaml,
  ],
  themes: [githubDark, githubLight],
  engine: createJavaScriptRegexEngine(),
});
