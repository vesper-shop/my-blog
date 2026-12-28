import { useRef, type ComponentProps } from "react";
import { Check, Copy } from "@my-blog/ui/icons";
import { Button } from "@my-blog/ui/components/button";
import { useCopy } from "@my-blog/ui/lib/use-copy";

import type { CodeCopyLabels } from "../types";

export function CodeBlock({
  labels,
  ...props
}: ComponentProps<"pre"> & { labels: CodeCopyLabels }) {
  const source = useRef<HTMLPreElement>(null);
  const { copied, copy } = useCopy(labels.codeCopyFailed);
  const label = copied ? labels.codeCopied : labels.copyCode;
  return (
    <div className="markdown-code-block">
      <pre {...props} ref={source} />
      <Button
        className="absolute right-1.5 top-1.5 text-muted-foreground"
        size="icon-xs"
        variant="ghost"
        aria-label={label}
        title={label}
        onClick={() => {
          if (source.current) void copy(source.current.textContent);
        }}
      >
        {copied ? (
          <Check aria-hidden="true" className="text-matcha" />
        ) : (
          <Copy aria-hidden="true" />
        )}
      </Button>
    </div>
  );
}
