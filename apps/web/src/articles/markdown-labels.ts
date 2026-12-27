import type { MarkdownLabels } from "@my-blog/markdown";

import type { InterfaceMessages } from "@/i18n/registry";

export function markdownLabels(messages: InterfaceMessages["article"]): MarkdownLabels {
  return {
    copyCode: messages.copyCode,
    nextImage: messages.nextImage,
    previousImage: messages.previousImage,
    openImage: messages.openImage,
    closeImage: messages.closeImage,
    showImage: messages.showImage,
    hideImage: messages.hideImage,
    imageDetails: messages.imageDetails,
    copyLink: messages.copyLink,
    linkCopied: messages.linkCopied,
    linkCopyFailed: messages.linkCopyFailed,
    showMore: messages.showMore,
    showLess: messages.showLess,
    codeCopied: messages.codeCopied,
    codeCopyFailed: messages.codeCopyFailed,
    canvas: messages.canvas,
    canvasRelationships: messages.canvasRelationships,
    canvasViewport: messages.canvasViewport,
    chart: messages.chart,
    diagram: messages.diagram,
    renderingDiagram: messages.renderingDiagram,
    spatialView: messages.spatialView,
  };
}
