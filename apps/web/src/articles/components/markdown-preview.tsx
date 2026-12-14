import { Markdown, type CompiledMarkdown } from "@my-blog/ui";
import { compileMarkdown } from "@my-blog/ui/markdown-compiler";
import type { StructuredBlockLabels } from "@my-blog/ui/structured-block.types";
import { useEffect, useState } from "react";

import { ArticleLink } from "./article-link";
import { StructuredBlock } from "./structured-block";

export function MarkdownPreview({
  markdown,
  labels,
  failure,
}: {
  markdown: string;
  labels: StructuredBlockLabels;
  failure: string;
}) {
  const [compiled, setCompiled] = useState<CompiledMarkdown | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      compileMarkdown({ labels, markdown, enrich: false, sourceOffsets: true }).then(
        (result) => {
          if (!current) return;
          setCompiled(result);
          setFailed(false);
        },
        () => {
          if (current) setFailed(true);
        },
      );
    }, 150);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [labels, markdown]);
  return (
    <>
      {failed ? (
        <p role="status" className="mb-4 text-sm text-destructive">
          {failure}
        </p>
      ) : null}
      {compiled ? (
        <Markdown
          compiled={compiled}
          labels={labels}
          link={ArticleLink}
          structuredBlock={StructuredBlock}
        />
      ) : null}
    </>
  );
}
