import { Markdown, type CompiledMarkdown, type MarkdownLabels } from "@my-blog/markdown";
import { compileMarkdown } from "@my-blog/markdown/compiler";
import { useEffect, useState } from "react";

import { ArticleLink } from "./article-link";
import { StructuredBlock } from "./structured-block";

export function MarkdownPreview({
  markdown,
  labels,
  failure,
}: {
  markdown: string;
  labels: MarkdownLabels;
  failure: string;
}) {
  const [compiled, setCompiled] = useState<CompiledMarkdown | null>(null);
  const [failed, setFailed] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      compileMarkdown({ cache: null, markdown, enrich: false, sourceOffsets: true }).then(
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
  }, [markdown]);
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
          photo={photo}
          onPhotoChange={setPhoto}
        />
      ) : null}
    </>
  );
}
