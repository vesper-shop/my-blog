export type CodeCopyLabels = { copyCode: string; codeCopied: string; codeCopyFailed: string };

export type ArticleImage = {
  photo: string;
  src: string;
  address: string | null;
  alt: string;
  caption: string;
  blurred: boolean;
};

export type ImageGalleryLabels = {
  closeImage: string;
  copyLink: string;
  hideImage: string;
  imageDetails: string;
  linkCopied: string;
  linkCopyFailed: string;
  nextImage: string;
  openImage: string;
  previousImage: string;
  showImage: string;
};

export type PostTextLabels = { showMore: string; showLess: string };

export type MarkdownLabels = CodeCopyLabels &
  ImageGalleryLabels &
  PostTextLabels & {
    canvas: string;
    canvasRelationships: string;
    canvasViewport: string;
    chart: string;
    diagram: string;
    renderingDiagram: string;
    spatialView: string;
  };

export type StructuredBlockProps = {
  language: "mermaid" | "vega" | "vega-lite" | "json-canvas";
  source: string;
  labels: MarkdownLabels;
};
