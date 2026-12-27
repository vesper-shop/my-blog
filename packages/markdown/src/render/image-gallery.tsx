import {
  Children,
  isValidElement,
  use,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";

import { Button } from "@my-blog/ui/components/button";
import { ChevronLeft, ChevronRight, Eye, EyeOff } from "@my-blog/ui/icons";
import { cn } from "@my-blog/ui/lib/cn";

import type { ImageGalleryLabels } from "../types";
import { ImageViewerContext } from "./image-viewer-context";

type GalleryImage = { figure: ReactNode; src: string; blurred: boolean; concealed: boolean };

const stackLimit = 6;
const gridLimit = 9;

export function ImageGallery({
  children,
  labels,
}: {
  children: ReactNode;
  labels: ImageGalleryLabels;
}) {
  const viewer = use(ImageViewerContext);
  if (!viewer) throw new Error("Image galleries require an image viewer");
  const figures = Children.toArray(children)
    .filter(isValidElement<{ "data-blur": boolean; children: ReactNode }>)
    .map((figure): GalleryImage => {
      const [image] = Children.toArray(figure.props.children);
      if (!isValidElement<{ src: string }>(image))
        throw new Error("Gallery figures start with their image");
      const { src } = image.props;
      const blurred = figure.props["data-blur"];
      return { figure, src, blurred, concealed: blurred && !viewer.revealed.includes(src) };
    });
  const count = figures.length;
  const layout = count === 1 ? "single" : count > stackLimit ? "grid" : "stack";
  const [front, setFront] = useState(0);
  const [viewed, setViewed] = useState<string | null>(null);
  const pendingTurn = useRef<ReturnType<typeof setTimeout> | null>(null);
  if (viewer.current !== viewed) {
    setViewed(viewer.current);
    const index = figures.findIndex(({ src }) => src === viewer.current);
    if (index !== -1) setFront(index);
  }
  const turn = (offset: number) => setFront((current) => (current + offset + count) % count);

  const pressFront = (event: MouseEvent<HTMLButtonElement>, src: string) => {
    if (pendingTurn.current) clearTimeout(pendingTurn.current);
    pendingTurn.current = null;
    if (event.detail === 1) pendingTurn.current = setTimeout(() => turn(1), 250);
    else viewer.open(src);
  };

  const cover = (
    { src, blurred, concealed }: GalleryImage,
    open: (event: MouseEvent<HTMLButtonElement>) => void,
    overlay: ReactNode,
  ) =>
    concealed ? (
      <button
        type="button"
        className="image-gallery-reveal"
        onClick={() => viewer.setRevealed((current) => [...current, src])}
      >
        <Eye aria-hidden="true" />
        {labels.showImage}
      </button>
    ) : (
      <>
        <button
          type="button"
          className="image-gallery-open"
          aria-label={labels.openImage}
          onClick={open}
        >
          {overlay}
        </button>
        {blurred && (
          <button
            type="button"
            className="image-gallery-hide"
            aria-label={labels.hideImage}
            title={labels.hideImage}
            onClick={() =>
              viewer.setRevealed((current) => current.filter((value) => value !== src))
            }
          >
            <EyeOff aria-hidden="true" />
          </button>
        )}
      </>
    );

  return (
    <div className="image-gallery" data-layout={layout}>
      {layout === "stack" ? (
        <>
          <div className="image-gallery-stack">
            {figures.map((item, index) => {
              const depth = (index - front + count) % count;
              return (
                <div
                  key={index}
                  className={cn("image-gallery-cell", item.concealed && "image-gallery-concealed")}
                  data-depth={Math.min(depth, 3)}
                  inert={depth !== 0}
                >
                  {item.figure}
                  {depth === 0 && cover(item, (event) => pressFront(event, item.src), null)}
                </div>
              );
            })}
          </div>
          <div className="image-gallery-controls">
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={labels.previousImage}
              title={labels.previousImage}
              onClick={() => turn(-1)}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <span aria-live="polite">
              {front + 1} / {count}
            </span>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={labels.nextImage}
              title={labels.nextImage}
              onClick={() => turn(1)}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </>
      ) : (
        <div className="image-gallery-grid">
          {figures.slice(0, gridLimit).map((item, index) => (
            <div
              key={index}
              className={cn("image-gallery-cell", item.concealed && "image-gallery-concealed")}
            >
              {item.figure}
              {cover(
                item,
                () => viewer.open(item.src),
                index === gridLimit - 1 && count > gridLimit ? (
                  <span>+{count - gridLimit}</span>
                ) : null,
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
