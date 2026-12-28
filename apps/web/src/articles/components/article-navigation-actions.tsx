import { useContext, useEffect, useState, type ReactNode } from "react";
import { ArticleReturnContext } from "./reading-trail";
import { Check, Pencil, Share2, Undo2 } from "@my-blog/ui/icons";

import { useCopy } from "@my-blog/ui/lib/use-copy";

import { LanguageAction } from "@/i18n/components/language-action";
import { IntentLink } from "@/shell/intent-link";

import type { InterfaceMessages } from "@/i18n/registry";

type ArticleNavigationActionsProps = {
  articleHref: string;
  children: ReactNode;
  edit: { enabled: false } | { enabled: true; href: string };
  messages: InterfaceMessages["article"];
};

type ArticleReturnLinkProps = {
  label: string;
  returnHref: string;
};

export function ArticleReturnLink({ label, returnHref }: ArticleReturnLinkProps) {
  const destination = useContext(ArticleReturnContext) ?? returnHref;
  return (
    <IntentLink className="article-return" href={destination}>
      <Undo2 aria-hidden="true" />
      {label}
    </IntentLink>
  );
}

export function ArticleNavigationActions({
  articleHref,
  children,
  edit,
  messages,
}: ArticleNavigationActionsProps) {
  const { copied, copy } = useCopy(messages.linkCopyFailed);
  const [fragment, setFragment] = useState("");
  useEffect(() => {
    const updateFragment = () => setFragment(window.location.hash);
    updateFragment();
    window.addEventListener("hashchange", updateFragment);
    return () => window.removeEventListener("hashchange", updateFragment);
  }, []);
  return (
    <div className="article-reading-actions">
      <div className="article-share">
        <button
          type="button"
          className="article-copy"
          aria-label={copied ? messages.linkCopied : messages.copyLink}
          onClick={() => void copy(new URL(articleHref, window.location.origin).href)}
        >
          {copied ? (
            <Check aria-hidden="true" className="text-matcha" />
          ) : (
            <Share2 aria-hidden="true" />
          )}
        </button>
      </div>
      <LanguageAction />
      {edit.enabled ? (
        <IntentLink
          className="article-edit"
          href={`${edit.href}${fragment}`}
          aria-label={messages.edit}
        >
          <Pencil aria-hidden="true" />
        </IntentLink>
      ) : null}
      {children}
    </div>
  );
}
