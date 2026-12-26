import { useContext, useEffect, useState, type ReactNode } from "react";
import { ArticleReturnContext } from "./reading-trail";
import { Check, Pencil, Share2, Undo2 } from "@my-blog/ui/icons";

import { toast } from "@my-blog/ui/components/toast";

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
  const [share, setShare] = useState<"idle" | "copying" | "copied">("idle");
  const [fragment, setFragment] = useState("");
  useEffect(() => {
    const updateFragment = () => setFragment(window.location.hash);
    updateFragment();
    window.addEventListener("hashchange", updateFragment);
    return () => window.removeEventListener("hashchange", updateFragment);
  }, []);
  useEffect(() => {
    if (share !== "copied") return;
    const timeout = window.setTimeout(() => setShare("idle"), 2000);
    return () => window.clearTimeout(timeout);
  }, [share]);
  async function copyLink() {
    setShare("copying");
    try {
      await navigator.clipboard.writeText(new URL(articleHref, window.location.origin).href);
      setShare("copied");
      toast.add({ id: "article-link", title: messages.linkCopied });
    } catch (error) {
      setShare("idle");
      if (!(error instanceof DOMException) || error.name !== "NotAllowedError") throw error;
      toast.add({ id: "article-link", title: messages.linkCopyFailed });
    }
  }
  return (
    <div className="article-reading-actions">
      <div className="article-share">
        <button
          type="button"
          className="article-copy"
          aria-label={messages.copyLink}
          disabled={share === "copying"}
          onClick={() => void copyLink()}
        >
          {share === "copied" ? (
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
