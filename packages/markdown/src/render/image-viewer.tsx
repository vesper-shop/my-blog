import { Dialog } from "@base-ui/react/dialog";
import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import { visit } from "unist-util-visit";

import { Button } from "@my-blog/ui/components/button";
import { Check, ChevronLeft, ChevronRight, Info, Share2, X } from "@my-blog/ui/icons";
import { useCopy } from "@my-blog/ui/lib/use-copy";

import type { ArtifactElement, CompiledMarkdown } from "../artifact";
import { momentAddress } from "../moment";
import type { ArticleImage, ImageGalleryLabels } from "../types";
import { ImageViewerContext } from "./image-viewer-context";
import { PhotoDetails } from "./photo-details";

const swipeDistance = 48;

export function articleImages(tree: CompiledMarkdown["tree"]) {
  const images = new Map<string, ArticleImage>();
  visit(tree, "element", (gallery: ArtifactElement) => {
    if (gallery.tagName !== "image-gallery") return;
    for (const figure of gallery.children) {
      if (figure.type !== "element") continue;
      const image = figure.children.find((child) => child.type === "element");
      if (!image) continue;
      const src = String(image.properties.src);
      if (images.has(src)) continue;
      const alt = String(image.properties.alt);
      images.set(src, {
        photo: String(images.size + 1),
        src,
        address: momentAddress(src),
        alt,
        caption: image.properties.title ? String(image.properties.title) : alt,
        blurred: figure.properties.dataBlur === true,
      });
    }
  });
  return [...images.values()];
}

export function ImageViewer({
  images,
  labels,
  photo,
  onPhotoChange,
  children,
}: {
  images: ArticleImage[];
  labels: ImageGalleryLabels;
  photo: string | null;
  onPhotoChange: (photo: string | null) => void;
  children: ReactNode;
}) {
  const popup = useRef<HTMLDivElement>(null);
  const swipe = useRef<number | null>(null);
  const [revealed, setRevealed] = useState<string[]>([]);
  const [detailed, setDetailed] = useState(true);
  const [closing, setClosing] = useState(false);
  if (closing && photo === null) setClosing(false);
  const viewable = images.filter(({ blurred, src }) => !blurred || revealed.includes(src));
  const position = viewable.findIndex((image) => image.photo === photo);
  const current = viewable[position];
  const described = viewable.some(({ address, caption }) => address !== null || caption !== "");
  const step = (offset: number) => {
    const next = viewable[(position + offset + viewable.length) % viewable.length];
    if (next) onPhotoChange(next.photo);
  };
  const close = () => {
    if (closing) return;
    setClosing(true);
    onPhotoChange(null);
  };

  return (
    <ImageViewerContext
      value={{
        current: current ? current.src : null,
        revealed,
        setRevealed,
        open: (src) => {
          const image = viewable.find((candidate) => candidate.src === src);
          if (image) onPhotoChange(image.photo);
        },
      }}
    >
      {children}
      <Dialog.Root
        open={position !== -1 && !closing}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <Dialog.Portal>
          <Dialog.Popup
            ref={popup}
            initialFocus={popup}
            className="image-viewer"
            aria-label={labels.openImage}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") step(-1);
              if (event.key === "ArrowRight") step(1);
            }}
          >
            {current && (
              <>
                <span className="image-viewer-count" aria-live="polite">
                  {position + 1} / {viewable.length}
                </span>
                <div className="image-viewer-rail">
                  <Dialog.Close render={<Control label={labels.closeImage} />}>
                    <X aria-hidden="true" />
                  </Dialog.Close>
                  {described && (
                    <Control
                      className="max-lg:hidden"
                      label={labels.imageDetails}
                      aria-pressed={detailed}
                      onClick={() => setDetailed(!detailed)}
                    >
                      <Info aria-hidden="true" />
                    </Control>
                  )}
                  <ShareControl key={current.photo} labels={labels} />
                </div>
                <div className="image-viewer-spread" data-detailed={described && detailed}>
                  <div
                    className="image-viewer-stage"
                    onClick={(event) => {
                      if (event.target === event.currentTarget) close();
                    }}
                    onPointerDown={(event) => {
                      swipe.current = event.pointerType === "mouse" ? null : event.clientX;
                    }}
                    onPointerUp={(event) => {
                      if (swipe.current === null) return;
                      const distance = event.clientX - swipe.current;
                      swipe.current = null;
                      if (Math.abs(distance) > swipeDistance) step(distance < 0 ? 1 : -1);
                    }}
                  >
                    <img
                      key={current.src}
                      src={current.address === null ? current.src : `${current.address}/original`}
                      style={
                        current.address === null ? {} : { backgroundImage: `url("${current.src}")` }
                      }
                      alt={current.alt}
                      draggable={false}
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <PhotoDetails key={current.src} image={current} />
                </div>
                {viewable.length > 1 && (
                  <>
                    <Control
                      className="image-viewer-step"
                      label={labels.previousImage}
                      onClick={() => step(-1)}
                    >
                      <ChevronLeft aria-hidden="true" />
                    </Control>
                    <Control
                      className="image-viewer-step"
                      label={labels.nextImage}
                      onClick={() => step(1)}
                    >
                      <ChevronRight aria-hidden="true" />
                    </Control>
                  </>
                )}
                {viewable.length > 1 && (
                  <ImageStrip
                    images={viewable}
                    position={position}
                    label={labels.openImage}
                    onPhotoChange={onPhotoChange}
                  />
                )}
              </>
            )}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </ImageViewerContext>
  );
}

const Control = ({ label, ...props }: ComponentProps<typeof Button> & { label: string }) => (
  <Button size="icon" variant="outline" aria-label={label} title={label} {...props} />
);

function ShareControl({ labels }: { labels: ImageGalleryLabels }) {
  const { copied, copy } = useCopy(labels.linkCopyFailed);
  return (
    <Control
      label={copied ? labels.linkCopied : labels.copyLink}
      onClick={() => void copy(window.location.href)}
    >
      {copied ? (
        <Check aria-hidden="true" className="text-matcha" />
      ) : (
        <Share2 aria-hidden="true" />
      )}
    </Control>
  );
}

const centerThumbnail = (thumbnail: HTMLButtonElement | null) => {
  if (thumbnail) thumbnail.scrollIntoView({ inline: "center", block: "nearest" });
};

function ImageStrip({
  images,
  position,
  label,
  onPhotoChange,
}: {
  images: ArticleImage[];
  position: number;
  label: string;
  onPhotoChange: (photo: string) => void;
}) {
  return (
    <div className="image-viewer-strip">
      {images.map((image, index) => (
        <button
          key={image.src}
          ref={index === position ? centerThumbnail : null}
          type="button"
          aria-label={`${label} ${index + 1}`}
          aria-current={index === position}
          onClick={() => onPhotoChange(image.photo)}
        >
          <img
            src={image.src}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
          />
        </button>
      ))}
    </div>
  );
}
