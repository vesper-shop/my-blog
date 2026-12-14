import { useSyncExternalStore } from "react";
import { ArrowUp } from "@my-blog/ui/icons";

import { subscribeToScroll } from "@/shell/scroll";

export function BackToTop({ label }: { label: string }) {
  const scrolled = useSyncExternalStore(
    subscribeToScroll,
    () => window.scrollY > window.innerHeight,
    () => false,
  );
  return (
    <button
      type="button"
      className="article-top"
      aria-label={label}
      title={label}
      data-visible={scrolled}
      onClick={() => window.scrollTo({ top: 0 })}
    >
      <ArrowUp aria-hidden="true" />
    </button>
  );
}
