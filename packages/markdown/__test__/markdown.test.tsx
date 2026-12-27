import type { MarkdownEmbed } from "@my-blog/content";
import { renderMarkdownEmbed } from "../src/embeds";
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";

import { extractHeadings, markdownParser } from "@my-blog/content";

import { CanvasBlock } from "../src/render/canvas-block";
import { compileMarkdown } from "../src/compile";
import { articleImages } from "../src/render/image-viewer";
import { renderMarkdown } from "./render";
import type { StructuredBlockProps } from "../src/types";

const labels = {
  canvas: "JSON Canvas",
  canvasRelationships: "Canvas relationships",
  canvasViewport: "Scrollable JSON Canvas",
  chart: "Vega-Lite chart",
  diagram: "Mermaid diagram",
  copyCode: "Copy code",
  nextImage: "Next image",
  previousImage: "Previous image",
  openImage: "View larger image",
  closeImage: "Close image",
  showImage: "Show image",
  hideImage: "Hide image",
  imageDetails: "Image details",
  copyLink: "Copy link",
  linkCopied: "Link copied",
  linkCopyFailed: "Could not copy the link",
  showMore: "Show more",
  showLess: "Show less",
  codeCopied: "Code copied",
  codeCopyFailed: "Copy failed",
  renderingDiagram: "Rendering diagram…",
  spatialView: "Spatial view",
};

function StructuredBlock(props: StructuredBlockProps) {
  if (props.language === "mermaid") return <p>{props.labels.renderingDiagram}</p>;
  if (props.language === "json-canvas") return <CanvasBlock {...props} />;
  return <p>{props.labels.chart}</p>;
}

describe("Markdown", () => {
  it("frames standalone images and stacks consecutive ones", async () => {
    const html = renderToStaticMarkup(
      await renderMarkdown({
        labels,
        structuredBlock: StructuredBlock,
        markdown:
          '![Lake](https://example.com/a.jpg "Morning lake")\n\nText ![inline](https://example.com/i.jpg) stays.\n\n![One|blur](https://example.com/1.jpg)\n![Two|320x200](https://example.com/2.jpg)\n\n![Three](https://example.com/3.jpg)',
      }),
    );
    expect(html).toContain(
      '<div class="image-gallery" data-layout="single"><div class="image-gallery-grid"><div class="image-gallery-cell"><figure class="markdown-figure" data-blur="false"><img src="https://example.com/a.jpg" alt="Lake" title="Morning lake" loading="lazy" decoding="async" referrerPolicy="no-referrer"/><figcaption>Morning lake</figcaption></figure><button type="button" class="image-gallery-open" aria-label="View larger image"></button></div></div></div>',
    );
    expect(html).toContain(
      '<p>Text <img src="https://example.com/i.jpg" alt="inline" loading="lazy" decoding="async" referrerPolicy="no-referrer"/> stays.</p>',
    );
    expect(html).toContain('<div class="image-gallery" data-layout="stack">');
    expect(html.match(/class="image-gallery-cell/gu)).toHaveLength(4);
    expect(html).toContain(
      '<div class="image-gallery-cell image-gallery-concealed" data-depth="0"><figure class="markdown-figure" data-blur="true"><img src="https://example.com/1.jpg" alt="One"',
    );
    expect(html).toContain("Show image</button>");
    expect(html).toContain(
      'alt="Two" loading="lazy" decoding="async" referrerPolicy="no-referrer" width="320" height="200"/>',
    );
  });

  it("stacks up to six images and grids more, capped at nine cells", async () => {
    const render = async (length: number) =>
      renderToStaticMarkup(
        await renderMarkdown({
          labels,
          structuredBlock: StructuredBlock,
          markdown: Array.from(
            { length },
            (_, index) => `![${index}](https://example.com/${index}.jpg)`,
          ).join("\n"),
        }),
      );
    const stack = await render(6);
    expect(stack).toContain('<div class="image-gallery" data-layout="stack">');
    expect(stack.match(/data-depth="0"/gu)).toHaveLength(1);
    expect(stack).toContain('<span aria-live="polite">1 / 6</span>');
    const grid = await render(11);
    expect(grid).toContain('<div class="image-gallery" data-layout="grid">');
    expect(grid.match(/class="image-gallery-cell"/gu)).toHaveLength(9);
    expect(grid).toContain("<span>+2</span>");
  });

  it("one number per image for the article viewer", async () => {
    const { tree } = await compileMarkdown({
      cache: null,
      enrich: false,
      sourceOffsets: false,
      markdown:
        '![Lake](https://example.com/a.jpg "Morning lake")\n\nText ![inline](https://example.com/i.jpg) stays.\n\n> ![Two|blur](https://example.com/b.jpg)\n\n![Again](https://example.com/a.jpg)\n![](https://moment.you-find.me/api/photos/bridge/original)',
    });
    expect(articleImages(tree)).toEqual([
      {
        photo: "1",
        src: "https://example.com/a.jpg",
        address: null,
        alt: "Lake",
        caption: "Morning lake",
        blurred: false,
      },
      {
        photo: "2",
        src: "https://example.com/b.jpg",
        address: null,
        alt: "Two",
        caption: "Two",
        blurred: true,
      },
      {
        photo: "3",
        src: "https://moment.kawa.ee/api/photos/bridge/thumb",
        address: "https://moment.kawa.ee/api/photos/bridge",
        alt: "",
        caption: "",
        blurred: false,
      },
    ]);
  });

  it("folds details blocks and keeps other raw HTML out", async () => {
    const html = renderToStaticMarkup(
      await renderMarkdown({
        labels,
        structuredBlock: StructuredBlock,
        markdown:
          '<details>\n<summary>Why now</summary>\n\nFirst\n\n<details open>\n<summary>Inner</summary>\n\n- a\n\n</details>\n\n</details>\n\n<details><summary>Short</summary>Body</details>\n\n<script>alert(1)</script>\n\n<div onclick="x">hidden</div>',
      }),
    );
    expect(html).toContain(
      '<details>\n<summary>Why now</summary>\n<p>First</p>\n<details open="">\n<summary>Inner</summary>\n<ul>\n<li>a</li>\n</ul>\n</details>\n</details>',
    );
    expect(html).toContain("<details><summary>Short</summary>Body</details>");
    expect(html).not.toMatch(/script|onclick/u);
  });

  it("renders callouts, foldable questions and colored marks", async () => {
    const html = renderToStaticMarkup(
      await renderMarkdown({
        labels,
        structuredBlock: StructuredBlock,
        markdown:
          "> [!NOTICE] Outdated\n> Read the newer article.\n\n> [!QA]- Why **Void**?\n> One config for [deploys](https://void.cloud).\n\nA ==mark== and =r=red== note.",
      }),
    ).replace(/<svg.*?<\/svg>/gu, "<svg/>");
    expect(html).toContain(
      '<div class="callout" data-callout="info" data-collapsible="false"><div class="callout-title"><div class="callout-title-icon" aria-hidden="true"><svg/></div><div class="callout-title-text">Outdated</div></div><div class="callout-content"><p>Read the newer article.</p></div></div>',
    );
    expect(html).toContain(
      '<details class="callout" data-callout="question" data-collapsible="true"><summary class="callout-title"><div class="callout-title-icon" aria-hidden="true"><svg/></div><div class="callout-title-text">Why <strong>Void</strong>?</div>',
    );
    expect(html).toContain(
      '<p>A <mark class="flexible-marker flexible-marker-default">mark</mark> and <mark class="flexible-marker flexible-marker-red">red</mark> note.</p>',
    );
  });

  it("keeps nested quotes and code markers out of callout detection", async () => {
    const html = renderToStaticMarkup(
      await renderMarkdown({
        labels,
        structuredBlock: StructuredBlock,
        markdown: "> > [!TIP] Nested tip.\n\n> `[!NOTE]` is code.\n\n> [!WARNING] Watch this.",
      }),
    );
    expect(html.match(/data-callout="tip"/gu)).toHaveLength(1);
    expect(html).not.toContain('data-callout="note"');
    expect(html).toContain('<div class="callout-title-text">Watch this.</div>');
    expect(html).toContain("<code>[!NOTE]</code>");
  });

  it("keeps the prototype canvas profiles and shorthand diagrams", async () => {
    const result = await renderMarkdown({
      labels,
      structuredBlock: StructuredBlock,
      markdown: `~~~embed:architecture
align: left
<svg viewBox="0 0 320 120"><title>Request path</title><desc>A request reaches the service.</desc><g class="node c-red"><rect x="10" y="20" width="120" height="60"/><text class="t" x="24" y="54">Client</text></g><path class="leader" d="M130 50 L190 50"/></svg>
~~~

~~~embed:storyboard
align: right
<svg viewBox="0 0 320 120"><title>Draft sequence</title><desc>A hand-drawn note.</desc><path class="scribble" d="M10 15 L130 13"/><text class="hand title" x="24" y="46">Draft</text></svg>
~~~

~~~embed:architecture
flowchart LR
客户端 [浏览器] --> API [服务]
~~~

~~~embed:storyboard
title: 发布流程
step: 编写 | 完成内容
step: 发布 | 上传产物
~~~`,
    });
    const html = renderToStaticMarkup(result);
    expect(html).toContain("markdown-embed-architecture");
    expect(html).toContain("markdown-embed-storyboard");
    expect(html).toContain('class="node c-red"');
    expect(html).toContain('class="scribble"');
    expect(html).toContain('class="leader"');
    expect(html).toContain("浏览器</tspan>");
    expect(html).toContain("发布流程</title>");
    expect(html).toContain('class="sketch-shadow"');
    expect(html).not.toContain("Rendering diagram");
  });
  it("preserves structured JSON entities and highlights tilde code fences", async () => {
    const result = await renderMarkdown({
      labels,
      structuredBlock: StructuredBlock,
      markdown:
        '~~~json-canvas\n{"nodes":[{"id":"one","type":"text","text":"&quot;quoted&quot;","x":0,"y":0,"width":200,"height":100}],"edges":[]}\n~~~\n\n~~~ts\nconst answer = 42;\n~~~',
    });
    const html = renderToStaticMarkup(result);
    expect(html).toContain("&amp;quot;quoted&amp;quot;");
    expect(html).toContain('data-language="ts"');
  });
  it("renders portable semantics and removes unsafe source HTML", async () => {
    const element = await renderMarkdown({
      structuredBlock: StructuredBlock,
      labels,
      markdown: `---
title: Render fixture
summary: Renderer coverage.
tags: []
---
> [!NOTE] Keep the boundary explicit.

Read [[target-article|the source]].

<script>alert(1)</script>

[unsafe](javascript:alert(1))
`,
    });
    const html = renderToStaticMarkup(element);
    expect(html).toContain('data-callout="note"');
    expect(html).toContain('href="/articles/target-article"');
    expect(html).not.toContain("<script");
    expect(html).not.toContain("javascript:");
  });

  it("preserves math and maps structured fences to dedicated components", async () => {
    const element = await renderMarkdown({
      structuredBlock: StructuredBlock,
      labels,
      markdown: `Inline $x^2$.

\`\`\`mermaid
graph LR
  A --> B
\`\`\`
`,
    });
    const html = renderToStaticMarkup(element);
    expect(html).toContain("katex");
    expect(html).toContain("Rendering diagram");
    expect(html).not.toContain("language-mermaid");
    expect(html).not.toContain('class="shiki');
  });

  it("uses the fine-grained Shiki bundle with aliases and dual themes", async () => {
    const element = await renderMarkdown({
      structuredBlock: StructuredBlock,
      labels,
      markdown: `\`\`\`ts
const answer: number = 42;
\`\`\`

\`\`\`bash
echo "ready"
\`\`\``,
    });
    const html = renderToStaticMarkup(element);
    expect(html).toContain('class="shiki shiki-themes github-light github-dark"');
    expect(html).toContain('data-language="ts"');
    expect(html).toContain('data-language="bash"');
    expect(html).toContain("--shiki-dark");
    expect(html).toContain('class="line"');
  });

  it("preserves literal code entities like my-workspace and escapes unknown languages", async () => {
    const element = await renderMarkdown({
      structuredBlock: StructuredBlock,
      labels,
      markdown: `Inline \`&lt;main&gt;\`.

\`\`\`unknown-language
&lt;main&gt;
\`\`\``,
    });
    const html = renderToStaticMarkup(element);
    expect(html).toContain("<code>&amp;lt;main&amp;gt;</code>");
    expect(html).toContain("&amp;lt;main&amp;gt;");
    expect(html).not.toContain("<main>");
  });

  it("leaves the document title to the article page", async () => {
    const element = await renderMarkdown({
      structuredBlock: StructuredBlock,
      labels,
      markdown: "## Body section",
    });
    const html = renderToStaticMarkup(element);
    expect(html).not.toContain("<h1");
    expect(html).toContain('<h2 id="body-section">Body section</h2>');
  });

  it("anchors every body heading and wraps wide tables", async () => {
    const element = await renderMarkdown({
      structuredBlock: StructuredBlock,
      labels,
      markdown: `# Body title

###### Detail

| Name | Value |
| --- | --- |
| A | B |`,
    });
    const html = renderToStaticMarkup(element);
    expect(html).toContain('<h1 id="body-title">Body title</h1>');
    expect(html).toContain('<h6 id="detail">Detail</h6>');
    expect(html).toContain('<div class="markdown-table-scroll" tabindex="0"><table>');
  });

  it("renders positioned JSON Canvas nodes", async () => {
    const valid = await renderMarkdown({
      structuredBlock: StructuredBlock,
      labels,
      markdown: `\`\`\`json-canvas
{"nodes":[{"id":"one","type":"text","text":"One","x":0,"y":0,"width":200,"height":100},{"id":"two","type":"text","text":"Two","x":300,"y":100,"width":200,"height":100}],"edges":[{"id":"one-two","fromNode":"one","toNode":"two"}]}
\`\`\``,
    });
    const validHtml = renderToStaticMarkup(valid);
    expect(validHtml).toContain('aria-label="JSON Canvas"');
    expect(validHtml).toContain("canvas-scene__edges");
    expect(validHtml).toContain("One → Two");
  });
});

it("renders embed fences without code highlighting or executable SVG content", async () => {
  const result = await renderMarkdown({
    labels,
    structuredBlock: StructuredBlock,
    markdown: `~~~embed:architecture
align: right
<svg viewBox="0 0 100 100" onload="alert(1)"><title>Safe canvas</title><desc>Static shapes</desc><script>alert(1)</script><foreignObject><iframe src="https://example.com"></iframe></foreignObject><rect width="100" height="100" fill="#123456" /></svg>
~~~

~~~embed:github
repo: owner/project
~~~

~~~embed:architecture
flowchart LR
A --> B
~~~`,
  });
  const html = renderToStaticMarkup(result);
  expect(html).toContain("markdown-embed-right");
  expect(html).toContain("Safe canvas");
  expect(html).toContain('fill="#123456"');
  expect(html).toContain('href="https://github.com/owner/project"');
  expect(html).toContain("Architecture flow");
  expect(html).toContain("markdown-embed-architecture");
  expect(html).not.toMatch(/onload|<script|<iframe|foreignObject|language-embed/iu);
});

it("renders link embeds through the article Markdown entrypoint", async () => {
  const result = await renderMarkdown({
    labels,
    structuredBlock: StructuredBlock,
    markdown: "```embed:link\nurl: https://example.com/article?a=1&b=2\nalign: right\n```",
  });
  const html = renderToStaticMarkup(result);
  expect(html).toContain('href="https://example.com/article?a=1&amp;b=2"');
  expect(html).toContain("markdown-embed-right");
  expect(html).not.toContain("language-embed:link");
});

it("renders playable media with automatic video previews and explicit poster overrides", async () => {
  const result = await renderMarkdown({
    labels,
    structuredBlock: StructuredBlock,
    markdown:
      "```embed:media\ntype: video\nsrc: ./media/demo.mp4\ntitle: Demo\ncaption: <script>text</script>\n```\n\n```embed:media\ntype: audio\nsrc: https://example.com/audio.mp3\n```\n\n```embed:media\ntype: video\nsrc: https://example.com/video.mp4#t=5\n```\n\n```embed:media\ntype: video\nsrc: ./custom.mp4\nposter: ./cover.jpg\n```",
  });
  const html = renderToStaticMarkup(result);
  expect(html).toContain('src="./media/demo.mp4#t=0.001"');
  expect(html).toContain('preload="metadata"');
  expect(html).toContain('src="https://example.com/video.mp4#t=5"');
  expect(html).toContain('src="./custom.mp4"');
  expect(html).toContain('poster="./cover.jpg"');
  expect(html).toContain("<audio");
  expect(html.match(/controls=""/gu)).toHaveLength(4);
  expect(html).toContain("&lt;script&gt;text&lt;/script&gt;");
  expect(html).not.toContain("autoPlay");
  expect(html).not.toContain("autoplay");
});

it("uses raw audio bytes for GitHub file-view media URLs", async () => {
  const result = await renderMarkdown({
    labels,
    structuredBlock: StructuredBlock,
    markdown:
      "```embed:media\ntype: audio\nsrc: https://github.com/Pleasurecruise/pleasure1234/blob/main/public/cat.mp3\n```",
  });
  const html = renderToStaticMarkup(result);
  expect(html).toContain(
    'src="https://raw.githubusercontent.com/Pleasurecruise/pleasure1234/main/public/cat.mp3"',
  );
  expect(html).not.toContain("/blob/");
  expect(html).toContain("<audio");
  expect(html).toContain('controls=""');
});

it("shares unique heading anchors with the table of contents for rich and empty headings", async () => {
  const markdown =
    "## Scope\n## Scope\n## Scope 2\n## ![Diagram](https://example.com/image.png)\n## 😀\n## ";
  const headings = extractHeadings(markdownParser.parse(markdown));
  const html = renderToStaticMarkup(
    await renderMarkdown({ labels, markdown, structuredBlock: StructuredBlock }),
  );
  const ids = [...html.matchAll(/<h[1-6] id="([^"]+)"/gu)].map((match) => match[1]);
  expect(ids).toEqual(["scope", "scope-2", "scope-2-2", "diagram", "section", "section-2"]);
  expect(ids).toEqual(headings.map((heading) => heading.id));
});

it("keeps frontmatter, math, strikethrough and code headings aligned with the contents", async () => {
  const markdown =
    "---\ntitle: Example\nsummary: Example\ntags: []\n---\n## ~~Old~~ $x^2$\n## `&lt;main&gt;`\n\n$$\n# not a heading\n$$\n\nReal\n----";
  const headings = extractHeadings(markdownParser.parse(markdown));
  const html = renderToStaticMarkup(
    await renderMarkdown({ labels, markdown, structuredBlock: StructuredBlock }),
  );
  const ids = [...html.matchAll(/<h[1-6] id="([^"]+)"/gu)].map((match) => match[1]);
  expect(headings.map((heading) => heading.title)).toEqual(["Old x^2", "&lt;main&gt;", "Real"]);
  expect(ids).toEqual(headings.map((heading) => heading.id));
  expect(ids).toHaveLength(3);
});

it("keeps an invalid embed diagnostic inside the block and renders the remaining article", async () => {
  const html = renderToStaticMarkup(
    await renderMarkdown({
      labels,
      structuredBlock: StructuredBlock,
      markdown: "Before.\n\n```embed:article\nid: removed-target\n```\n\nAfter.",
    }),
  );
  expect(html).toContain('role="alert"');
  expect(html).toContain("Invalid article list URL");
  expect(html).toContain("removed-target");
  expect(html).toContain("Before.");
  expect(html).toContain("After.");
  expect(html).not.toContain('href="/articles/removed-target"');
});

it.each([
  "https://blog.kawa.ee/articles/resolved-slug",
  "url: https://blog.kawa.ee/articles/resolved-slug",
])("resolves article metadata for %s", async (source) => {
  const read = vi.fn(async (embed: MarkdownEmbed) =>
    renderMarkdownEmbed(embed, {
      kind: "articleList",
      items: [
        {
          href: "/articles/resolved-slug",
          title: "Automatic title",
          description: "Automatic summary",
        },
      ],
    }),
  );
  const element = await renderMarkdown({
    labels,
    structuredBlock: () => null,
    markdown: `Reading list.\n\n\`\`\`embed:article\n${source}\n\`\`\``,
    embeds: read,
  });
  const stream = await renderToReadableStream(element);
  const html = await new Response(stream).text();
  expect(read).toHaveBeenCalledWith({
    kind: "articleList",
    align: "wide",
    urls: ["https://blog.kawa.ee/articles/resolved-slug"],
  });
  expect(html).toContain('href="/articles/resolved-slug"');
  expect(html).toContain("Automatic title");
  expect(html).toContain("Automatic summary");
  expect(html).not.toContain("Article unavailable");
});

it("keeps generated footnote headings outside article heading anchors", async () => {
  const html = renderToStaticMarkup(
    await renderMarkdown({
      labels,
      structuredBlock: StructuredBlock,
      markdown: "## Body\n\nA note[^one].\n\n[^one]: Footnote text.",
    }),
  );
  expect(html).toContain('<h2 id="body">Body</h2>');
  expect(html).toContain('id="footnote-label"');
  expect(html).toContain("Footnote text.");
  expect(html).toContain('href="#user-content-fn-one"');
  expect(html).toContain('id="user-content-fn-one"');
  expect(html).toContain('href="#user-content-fnref-one"');
  expect(html).toContain('id="user-content-fnref-one"');
});

it("renders empty embed fences as block diagnostics", async () => {
  const html = renderToStaticMarkup(
    await renderMarkdown({
      labels,
      structuredBlock: StructuredBlock,
      markdown: "Before.\n\n```embed:article\n```\n\nAfter.",
    }),
  );
  expect(html).toContain('role="alert"');
  expect(html).toContain("Before.");
  expect(html).toContain("After.");
});

it("preserves heading identities when footnote definitions precede body headings", async () => {
  const html = renderToStaticMarkup(
    await renderMarkdown({
      labels,
      structuredBlock: StructuredBlock,
      markdown: "[^one]:\n    ## Note heading\n\n## Body heading\n\nA note[^one].",
    }),
  );
  expect(html).toContain('<h2 id="body-heading">Body heading</h2>');
  expect(html).toContain('<h2 id="note-heading">Note heading</h2>');
});

it("does not rewrite wiki-like math annotations into article links", async () => {
  const html = renderToStaticMarkup(
    await renderMarkdown({
      labels,
      structuredBlock: StructuredBlock,
      markdown: "[[real]] and $[[math-only]]$.",
    }),
  );
  expect(html).toContain('href="/articles/real"');
  expect(html).not.toContain('href="/articles/math-only"');
  expect(html).toContain('encoding="application/x-tex">[[math-only]]</annotation>');
});

it("hides Obsidian comments and links wiki headings", async () => {
  const html = renderToStaticMarkup(
    await renderMarkdown({
      labels,
      structuredBlock: StructuredBlock,
      markdown:
        "Visible %%hidden%% text.\n\n%%\nprivate draft\n%%\n\n[[note#Deep Dive|dive]] and [[#Local Part]].\n\n`%%kept%%`",
    }),
  );
  expect(html).toContain("<p>Visible  text.</p>");
  expect(html).not.toContain("private draft");
  expect(html).not.toContain("<p></p>");
  expect(html).toContain('<a href="/articles/note#deep-dive">dive</a>');
  expect(html).toContain('<a href="#local-part">Local Part</a>');
  expect(html).toContain("<code>%%kept%%</code>");
});
