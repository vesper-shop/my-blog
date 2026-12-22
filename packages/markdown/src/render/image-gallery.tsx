import { Dialog } from "@base-ui/react/dialog";
import { Children, isValidElement, useRef, useState, type MouseEvent, type ReactNode } from "react";

import { Button } from "@my-blog/ui/components/button";
import { ChevronLeft, ChevronRight, Eye, EyeOff, X } from "@my-blog/ui/icons";
import { cn } from "@my-blog/ui/lib/cn";

import type { ImageGalleryLabels } from "../types";

const stackLimit = 6;
const gridLimit = 9;

export function ImageGallery({
  children,
  labels,
}: {
  children: ReactNode;
  labels: ImageGalleryLabels;
}) {
  const figures = Children.toArray(children).filter(isValidElement<{ "data-blur"?: boolean }>);
  const count = figures.length;
  const layout = count === 1 ? "single" : count > stackLimit ? "grid" : "stack";
  const [revealed, setRevealed] = useState<number[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [front, setFront] = useState(0);
  const swipe = useRef<number | null>(null);
  const pendingTurn = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blurred = (index: number) => Boolean(figures[index]?.props["data-blur"]);
  const concealed = (index: number) => blurred(index) && !revealed.includes(index);
  const viewable = figures.flatMap((_, index) => (concealed(index) ? [] : [index]));
  const position = active === null ? 0 : viewable.indexOf(active);
  const step = (offset: number) => {
    const next = viewable[(position + offset + viewable.length) % viewable.length];
    if (next !== undefined) setActive(next);
  };
  const turn = (offset: number) => setFront((current) => (current + offset + count) % count);

  const pressFront = (event: MouseEvent<HTMLButtonElement>) => {
    if (pendingTurn.current) clearTimeout(pendingTurn.current);
    pendingTurn.current = null;
    if (event.detail === 1) pendingTurn.current = setTimeout(() => turn(1), 250);
    else setActive(front);
  };

  const cover = (
    index: number,
    open: (event: MouseEvent<HTMLButtonElement>) => void,
    overlay: ReactNode,
  ) =>
    concealed(index) ? (
      <button
        type="button"
        className="image-gallery-reveal"
        onClick={() => setRevealed((current) => [...current, index])}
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
        {blurred(index) && (
          <button
            type="button"
            className="image-gallery-hide"
            aria-label={labels.hideImage}
            title={labels.hideImage}
            onClick={() => setRevealed((current) => current.filter((value) => value !== index))}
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
            {figures.map((figure, index) => {
              const depth = (index - front + count) % count;
              return (
                <div
                  key={index}
                  className={cn(
                    "image-gallery-cell",
                    concealed(index) && "image-gallery-concealed",
                  )}
                  data-depth={Math.min(depth, 3)}
                  inert={depth !== 0}
                >
                  {figure}
                  {depth === 0 && cover(index, pressFront, null)}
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
          {figures.slice(0, gridLimit).map((figure, index) => (
            <div
              key={index}
              className={cn("image-gallery-cell", concealed(index) && "image-gallery-concealed")}
            >
              {figure}
              {cover(
                index,
                () => setActive(index),
                index === gridLimit - 1 && count > gridLimit ? (
                  <span>+{count - gridLimit}</span>
                ) : null,
              )}
            </div>
          ))}
        </div>
      )}
      <Dialog.Root
        open={active !== null}
        onOpenChange={(open) => {
          if (open) return;
          if (active !== null && layout === "stack") setFront(active);
          setActive(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="image-lightbox-backdrop" />
          <Dialog.Popup
            className="image-lightbox"
            aria-label={labels.openImage}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") step(-1);
              if (event.key === "ArrowRight") step(1);
            }}
            onPointerDown={(event) => {
              swipe.current = event.pointerType === "mouse" ? null : event.clientX;
            }}
            onPointerUp={(event) => {
              if (swipe.current === null) return;
              const distance = event.clientX - swipe.current;
              swipe.current = null;
              if (Math.abs(distance) > 48 && viewable.length > 1) step(distance < 0 ? 1 : -1);
            }}
          >
            <div
              className="image-lightbox-stage"
              onClick={(event) => {
                if (event.target === event.currentTarget) setActive(null);
              }}
            >
              {active !== null && figures[active]}
            </div>
            {viewable.length > 1 && (
              <>
                <span className="image-lightbox-counter" aria-live="polite">
                  {position + 1} / {viewable.length}
                </span>
                <div className="image-lightbox-step" data-direction="previous">
                  <Button
                    size="icon-lg"
                    variant="ghost"
                    aria-label={labels.previousImage}
                    title={labels.previousImage}
                    onClick={() => step(-1)}
                  >
                    <ChevronLeft aria-hidden="true" />
                  </Button>
                </div>
                <div className="image-lightbox-step" data-direction="next">
                  <Button
                    size="icon-lg"
                    variant="ghost"
                    aria-label={labels.nextImage}
                    title={labels.nextImage}
                    onClick={() => step(1)}
                  >
                    <ChevronRight aria-hidden="true" />
                  </Button>
                </div>
              </>
            )}
            <div className="image-lightbox-close">
              <Dialog.Close
                render={
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={labels.closeImage}
                    title={labels.closeImage}
                  />
                }
              >
                <X aria-hidden="true" />
              </Dialog.Close>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
