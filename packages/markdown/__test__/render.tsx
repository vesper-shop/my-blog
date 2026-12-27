import type { MarkdownEmbed } from "@my-blog/content";
import type { ComponentProps } from "react";

import { Markdown } from "../src/render/markdown";
import type { ArtifactElement } from "../src/artifact";
import type { ResolvedEmbed } from "../src/embeds";
import { compileMarkdown } from "../src/compile";
import type { MarkdownLabels } from "../src/types";

export async function renderMarkdown({
  structuredBlock,
  embeds,
  labels,
  markdown,
  cache = null,
}: {
  labels: MarkdownLabels;
  markdown: string;
  cache?: Parameters<typeof compileMarkdown>[0]["cache"];
  structuredBlock: ComponentProps<typeof Markdown>["structuredBlock"];
  embeds?: (embed: MarkdownEmbed) => Promise<ArtifactElement>;
}) {
  const compiled = await compileMarkdown({
    cache,
    markdown,
    enrich: embeds !== undefined,
    sourceOffsets: false,
  });
  const cards = compiled.deferredEmbeds.map(async (embed): Promise<ResolvedEmbed> => {
    if (!embeds) throw new Error("Deferred embeds require a resolver");
    return { kind: "card", card: await embeds(embed) };
  });
  return (
    <Markdown
      compiled={compiled}
      embeds={cards}
      labels={labels}
      structuredBlock={structuredBlock}
      photo={null}
      onPhotoChange={() => {}}
    />
  );
}
