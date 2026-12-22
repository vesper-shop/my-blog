import { useSyncExternalStore } from "react";
import type { ArticleHeading } from "@my-blog/content";

import { subscribeToScroll } from "@/shell/scroll";

export function ArticleOutline({ headings, label }: { headings: ArticleHeading[]; label: string }) {
  const active = useSyncExternalStore(
    subscribeToScroll,
    () =>
      headings.findLastIndex(({ id }) => {
        const target = document.getElementById(id);
        return target !== null && target.getBoundingClientRect().top <= window.innerHeight * 0.3;
      }),
    () => -1,
  );
  if (headings.length < 2) return null;
  return (
    <nav className="article-toc" aria-label={label}>
      <ol>
        {headings.map(({ depth, id, title }, index) => (
          <li key={id} data-depth={depth}>
            <a
              href={`#${encodeURIComponent(id)}`}
              title={title}
              aria-current={index === active ? "location" : "false"}
            >
              <span
                className="article-toc-bar"
                aria-hidden="true"
                style={{ width: `${title.length}ch` }}
              />
              <span className="article-toc-label">{title}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
