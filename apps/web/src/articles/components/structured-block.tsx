import type { StructuredBlockProps } from "@my-blog/markdown";
import { ClientOnly } from "@tanstack/react-router";
import { createClientOnlyFn } from "@tanstack/react-start";
import { lazy, Suspense, type ReactNode } from "react";

const MermaidBlock = lazy(
  createClientOnlyFn(() =>
    import("@my-blog/markdown/mermaid-block").then((module) => ({ default: module.MermaidBlock })),
  ),
);
const VegaBlock = lazy(
  createClientOnlyFn(() =>
    import("@my-blog/markdown/vega-block").then((module) => ({ default: module.VegaBlock })),
  ),
);
const CanvasBlock = lazy(
  createClientOnlyFn(() =>
    import("@my-blog/markdown/canvas-block").then((module) => ({ default: module.CanvasBlock })),
  ),
);

function Deferred({ children }: { children: ReactNode }) {
  return (
    <ClientOnly>
      <Suspense fallback={null}>{children}</Suspense>
    </ClientOnly>
  );
}

export function StructuredBlock({ language, ...props }: StructuredBlockProps) {
  const Block =
    language === "mermaid" ? MermaidBlock : language === "json-canvas" ? CanvasBlock : VegaBlock;
  return (
    <Deferred>
      <Block {...props} />
    </Deferred>
  );
}
