import { visibilitySchema } from "@my-blog/content";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@my-blog/ui/components/alert-dialog";
import { Button } from "@my-blog/ui/components/button";
import { Input } from "@my-blog/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@my-blog/ui/components/select";
import { Save, X } from "@my-blog/ui/icons";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

import { articleReturnHref } from "@/articles/navigation";
import type { ArticleEditorProps } from "@/articles/types";
import { ArticleEditorWorkspace } from "./article-editor-workspace";
import { DeleteAction } from "./delete-action";

const saveResponseSchema = z.object({ article: z.object({ id: z.string() }) });

export function ArticleEditor(props: ArticleEditorProps) {
  const { messages } = props;
  const article = props.mode === "edit" ? props.article : null;
  const translationLocale = article && article.locale !== "zh" ? article.locale : null;
  const initialBody = props.mode === "edit" ? props.article.body : "";
  const initialSummary = props.mode === "edit" ? props.article.summary : "";
  const initialTags = props.mode === "edit" ? props.article.tags : [];
  const initialTitle = props.mode === "edit" ? props.article.title : "";
  const navigate = useNavigate();
  const leaving = useRef(false);
  const saveInFlight = useRef(false);
  const { searchStr } = useLocation();
  const source = articleReturnHref(new URLSearchParams(searchStr).get("from") ?? undefined);
  const context = source === "/" ? "" : `?${new URLSearchParams({ from: source })}`;
  const [title, setTitle] = useState(initialTitle);
  const [summary, setSummary] = useState(initialSummary);
  const [markdown, setMarkdown] = useState(initialBody);
  const [tags, setTags] = useState(initialTags.join(", "));
  const [saving, setSaving] = useState(false);
  const [visibility, setVisibility] = useState(article?.visibility ?? "public");
  const [error, setError] = useState<string | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [leaveHref, setLeaveHref] = useState<string | null>(null);
  const dirty =
    title !== initialTitle ||
    summary !== initialSummary ||
    markdown.trimEnd() !== initialBody.trimEnd() ||
    tags !== initialTags.join(", ") ||
    visibility !== (article?.visibility ?? "public");
  useEffect(() => {
    function beforeUnload(event: BeforeUnloadEvent) {
      if (dirty && !leaving.current) event.preventDefault();
    }
    function beforeLink(event: MouseEvent) {
      if (
        !dirty ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (
        !(anchor instanceof HTMLAnchorElement) ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download")
      )
        return;
      const destination = new URL(anchor.href);
      if (
        destination.origin === location.origin &&
        destination.pathname === location.pathname &&
        destination.search === location.search
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      setLeaveHref(anchor.href);
      setDiscardOpen(true);
    }
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", beforeLink, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", beforeLink, true);
    };
  }, [dirty]);

  const returnHref = article === null ? "/" : `/articles/${article.id}${context}`;

  async function save() {
    if (saveInFlight.current || !title.trim() || !summary.trim() || !markdown.trim()) return;
    saveInFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(
        article === null ? "/api/articles" : `/api/articles/${article.id}`,
        {
          method: article === null ? "POST" : "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            ...(article === null
              ? {}
              : {
                  expectedHash: article.contentHash,
                  expectedUpdatedAt: article.updatedAt,
                  visibility,
                }),
            title: title.trim(),
            summary: summary.trim(),
            body: markdown.trimEnd(),
            ...(translationLocale
              ? { locale: translationLocale }
              : {
                  tags: [
                    ...new Set(
                      tags
                        .split(",")
                        .map((tag) => tag.trim())
                        .filter(Boolean),
                    ),
                  ],
                }),
          }),
        },
      );
      if (!response.ok) {
        setError(response.status === 409 ? messages.stale : messages.saveFailed);
        return;
      }
      const result = saveResponseSchema.parse(await response.json());
      leaving.current = true;
      // Reset the client route cache so reopening the editor cannot restore the pre-save draft.
      window.location.replace(`/articles/${result.article.id}${context}${window.location.hash}`);
    } catch {
      setError(messages.saveFailed);
    } finally {
      if (!leaving.current) {
        saveInFlight.current = false;
        setSaving(false);
      }
    }
  }

  function leave() {
    if (dirty) {
      setLeaveHref(null);
      setDiscardOpen(true);
      return;
    }
    void navigate({ href: returnHref });
  }

  return (
    <section
      aria-label={messages.bodyLabel}
      className="article-editor"
      id="article"
      lang={article?.locale ?? "zh"}
      onKeyDown={(event) => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
          event.preventDefault();
          void save();
        }
      }}
    >
      <header className="article-editor-header">
        <h1 className="min-w-0 flex-1 truncate font-medium text-xl leading-snug text-foreground sm:text-2xl">
          {title.trim() || messages.titleLabel}
        </h1>
        <div className="flex items-center gap-1">
          {article === null ? null : (
            <DeleteAction
              expectedUpdatedAt={article.updatedAt}
              expectedHash={article.contentHash}
              id={article.id}
              messages={messages}
            />
          )}
          <Button
            aria-label={messages.cancel}
            className="h-8 w-8 text-muted-foreground"
            disabled={saving}
            onClick={leave}
            size="icon-sm"
            variant="outline"
          >
            <X />
          </Button>
          <Button
            aria-label={messages.save}
            className="h-8 w-8"
            disabled={saving || !title.trim() || !summary.trim() || !markdown.trim()}
            onClick={save}
            size="icon-sm"
            variant="inverse"
          >
            <Save />
          </Button>
        </div>
      </header>

      <div className="article-editor-fields" data-visibility={article !== null}>
        <label className="article-editor-field" htmlFor="article-title">
          <span>{messages.titleLabel}</span>
          <Input
            className="h-8 px-2.5"
            autoFocus
            disabled={saving}
            id="article-title"
            onChange={(event) => setTitle(event.target.value)}
            placeholder={messages.titleLabel}
            value={title}
          />
        </label>
        <label className="article-editor-field" htmlFor="article-tags">
          <span>{messages.tagsLabel}</span>
          <Input
            className="h-8 px-2.5"
            disabled={saving}
            id="article-tags"
            readOnly={translationLocale !== null}
            onChange={(event) => setTags(event.target.value)}
            placeholder={messages.tagsHint}
            value={tags}
          />
        </label>
        {article === null ? null : (
          <label className="article-editor-field" htmlFor="article-visibility">
            <span>{messages.visibility}</span>
            <Select
              disabled={saving}
              value={visibility}
              items={[
                { value: "public", label: messages.public },
                { value: "private", label: messages.private },
              ]}
              onValueChange={(value) => {
                if (value !== null) setVisibility(visibilitySchema.parse(value));
              }}
            >
              <SelectTrigger id="article-visibility" size="sm" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="public">{messages.public}</SelectItem>
                <SelectItem value="private">{messages.private}</SelectItem>
              </SelectContent>
            </Select>
          </label>
        )}
        <label className="article-editor-field article-editor-summary" htmlFor="article-summary">
          <span>{messages.summaryLabel}</span>
          <Input
            className="h-8 px-2.5"
            disabled={saving}
            id="article-summary"
            onChange={(event) => setSummary(event.target.value)}
            placeholder={messages.summaryHint}
            value={summary}
          />
        </label>
      </div>

      {error === null ? null : (
        <p className="text-destructive mt-4 text-sm" role="alert">
          {error}
        </p>
      )}

      <ArticleEditorWorkspace
        disabled={saving}
        markdown={markdown}
        messages={messages}
        onChange={setMarkdown}
      />

      <AlertDialog onOpenChange={setDiscardOpen} open={discardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{messages.discardTitle}</AlertDialogTitle>
            <AlertDialogDescription>{messages.discardDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{messages.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                leaving.current = true;
                if (leaveHref && new URL(leaveHref).origin !== location.origin)
                  window.location.assign(leaveHref);
                else void navigate({ href: leaveHref ?? returnHref });
              }}
              variant="destructive"
            >
              {messages.discard}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
