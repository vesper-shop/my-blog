import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import type { PostTextLabels } from "../types";

export function PostText({ children, labels }: { children: ReactNode; labels: PostTextLabels }) {
  const id = useId();
  const content = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  useEffect(() => {
    const node = content.current;
    if (node) setOverflowing(node.scrollHeight > node.clientHeight);
  }, []);
  return (
    <div className="post-text" data-expanded={expanded} data-overflowing={overflowing}>
      <div id={id} ref={content} className="post-text-content">
        {children}
      </div>
      {overflowing && (
        <button
          type="button"
          className="post-text-toggle"
          aria-controls={id}
          aria-expanded={expanded}
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? labels.showLess : labels.showMore}
        </button>
      )}
    </div>
  );
}
