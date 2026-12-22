import mermaid from "mermaid";
import { useCallback, useId } from "react";

import type { StructuredBlockProps } from "../types";

export function MermaidBlock({
  labels: { diagram, renderingDiagram },
  source,
}: Pick<StructuredBlockProps, "labels" | "source">) {
  const id = `mermaid-${useId().replaceAll(":", "")}`;
  const mount = useCallback(
    (target: HTMLDivElement) => {
      let version = 0;

      async function render() {
        version += 1;
        target.textContent = renderingDiagram;
        const style = getComputedStyle(document.documentElement);
        const token = (name: string) => style.getPropertyValue(`--${name}`).trim();
        const [background, foreground, muted, mutedForeground, border, primary, amber, matcha] = [
          "background",
          "foreground",
          "muted",
          "muted-foreground",
          "border-strong",
          "primary",
          "amber",
          "matcha",
        ].map(token);
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "base",
          themeVariables: {
            darkMode: style.colorScheme === "dark",
            fontFamily: token("type-interface"),
            fontSize: "14px",
            background,
            mainBkg: muted,
            primaryColor: muted,
            primaryTextColor: foreground,
            primaryBorderColor: border,
            secondaryColor: background,
            secondaryTextColor: foreground,
            secondaryBorderColor: border,
            tertiaryColor: background,
            tertiaryTextColor: foreground,
            tertiaryBorderColor: border,
            nodeBorder: border,
            nodeTextColor: foreground,
            textColor: foreground,
            titleColor: foreground,
            lineColor: mutedForeground,
            clusterBkg: background,
            clusterBorder: border,
            edgeLabelBackground: background,
            noteBkgColor: background,
            noteTextColor: foreground,
            noteBorderColor: amber,
            actorBkg: muted,
            actorBorder: border,
            actorTextColor: foreground,
            actorLineColor: mutedForeground,
            signalColor: mutedForeground,
            signalTextColor: foreground,
            labelBoxBkgColor: muted,
            labelBoxBorderColor: border,
            labelTextColor: foreground,
            loopTextColor: foreground,
            activationBkgColor: muted,
            activationBorderColor: primary,
            sequenceNumberColor: background,
            pie1: primary,
            pie2: matcha,
            pie3: amber,
            pie4: mutedForeground,
            pieOpacity: "1",
            pieStrokeColor: background,
            pieOuterStrokeColor: border,
            pieTitleTextColor: foreground,
            pieSectionTextColor: background,
            pieLegendTextColor: foreground,
            git0: primary,
            git1: matcha,
            git2: amber,
            git3: mutedForeground,
          },
        });
        const { svg } = await mermaid.render(`${id}-${version}`, source);
        target.innerHTML = svg;
        for (const image of target.children) image.setAttribute("aria-label", diagram);
      }

      let rendering = render();
      const rerender = () => {
        rendering = rendering.then(render);
      };
      const observer = new MutationObserver(rerender);
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });
      const scheme = matchMedia("(prefers-color-scheme: dark)");
      scheme.addEventListener("change", rerender);

      return () => {
        observer.disconnect();
        scheme.removeEventListener("change", rerender);
      };
    },
    [diagram, id, renderingDiagram, source],
  );

  return (
    <figure className="structured-block diagram-block" aria-label={diagram}>
      <div ref={mount} />
    </figure>
  );
}
