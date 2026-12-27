import {
  extractHeadings,
  markdownParser,
  readArticleDocument,
  resolveLocale,
  type ArticleSummary,
} from "@my-blog/content";
import { Markdown } from "@my-blog/markdown";
import { compileMarkdown } from "@my-blog/markdown/compiler";
import { createFileRoute, notFound, redirect, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { env } from "cloudflare:workers";
import { z } from "zod";

import {
  adjacentArticles,
  getArticleEdition,
  getArticleMetadata,
  localizeArticles,
  readEmbed,
} from "@/articles";
import { markdownLabels } from "@/articles/markdown-labels";
import { articleReturnHref } from "@/articles/navigation";
import { ArticleAddress } from "@/articles/components/article-address";
import { ArticleHeader } from "@/articles/components/article-header";
import { ArticleLink } from "@/articles/components/article-link";
import {
  ArticleNavigationActions,
  ArticleReturnLink,
} from "@/articles/components/article-navigation-actions";
import { ArticleOutline } from "@/articles/components/article-outline";
import { AmbientMusic } from "@/articles/components/ambient-music";
import { BackToTop } from "@/articles/components/back-to-top";
import { articleOpenGraphVersion } from "@/articles/components/article-open-graph-card";
import { ArticlePager } from "@/articles/components/article-pager";
import type { ExistingArticleEditor } from "@/articles/types";
import { ArticleEditorShell } from "@/articles/components/editor-shell";
import { ReferencePosition } from "@/articles/components/reference-position";
import { StructuredBlock } from "@/articles/components/structured-block";
import { getPrincipal } from "@/auth/owner";
import { interfaceLocales, localizedAlternates, localizedPath } from "@/i18n/registry";
import { getInterfaceI18n } from "@/i18n/server";
import { useInterfaceI18n } from "@/i18n/client";
import { siteAuthor, siteAuthorUrl, siteName } from "@/shell/site";
import { ThemeAction } from "@/theme/components/theme-action";

const articleSearchSchema = z.object({
  edit: z.string().optional(),
  from: z.string().optional(),
  locale: z.string().optional(),
});

const articlePageSearchSchema = articleSearchSchema.extend({
  photo: z.string().nullable().default(null),
});

const socialImageUrl = (id: string, contentHash: string) =>
  new URL(
    `/articles/${id}/opengraph-image?v=${contentHash}-${articleOpenGraphVersion}`,
    env.SITE_URL,
  ).href;

const getArticleMetadataTags = createServerFn({ method: "GET" })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    const article = await getArticleMetadata(env, data.id);
    if (!article) return null;
    const { language: requestedLanguage } = getInterfaceI18n();
    const translation = article.editions[requestedLanguage];
    const language = translation === undefined ? "zh" : requestedLanguage;
    const edition = translation === undefined ? article.editions.zh : translation;
    const path = `/articles/${article.id}`;
    const canonical = new URL(localizedPath(path, language), env.SITE_URL);
    return {
      alternates: localizedAlternates(path, Object.keys(article.editions), env.SITE_URL),
      canonical: canonical.href,
      createdAt: article.createdAt,
      markdown: new URL(localizedPath(`${path}.md`, language), env.SITE_URL).href,
      socialImage: socialImageUrl(article.id, article.contentHash),
      summary: edition.summary,
      tags: article.tags,
      title: edition.title,
      updatedAt: article.updatedAt,
    };
  });

const getArticlePage = createServerFn({ method: "GET" })
  .validator(articleSearchSchema.extend({ id: z.string() }))
  .handler(async ({ data }) => {
    const principal = await getPrincipal();
    const i18n = getInterfaceI18n();
    const editing = principal === "owner" && data.edit === "1";
    const requestedLocale = editing && data.locale === "zh" ? "zh-CN" : i18n.code;
    const edition = await getArticleEdition(env, principal, data.id, requestedLocale);
    if (!edition) throw notFound();
    const { article, locale, text } = edition;
    const language = locale === "en" || locale === "ja" ? locale : "zh";
    const document = readArticleDocument(text.markdown);
    const returnHref = articleReturnHref(data.from);
    const context = returnHref === "/" ? "" : `&${new URLSearchParams({ from: returnHref })}`;
    if (editing) {
      if (locale === "zh" && requestedLocale !== "zh-CN")
        throw redirect({ href: `/articles/${article.id}?edit=1&locale=zh${context}` });
      const editor: ExistingArticleEditor = {
        locale: language,
        body: document.body,
        contentHash: article.contentHash,
        updatedAt: article.updatedAt,
        id: article.id,
        summary: text.summary,
        tags: article.tags,
        title: text.title,
        visibility: article.visibility,
      };
      return { editor, editorLocale: requestedLocale };
    }
    const labels = markdownLabels(i18n.messages.article);
    const [compiled, adjacent] = await Promise.all([
      compileMarkdown({
        cache: article.visibility === "public" ? env.KNOWLEDGE_CACHE : null,
        enrich: true,
        sourceOffsets: false,
        markdown: document.body,
      }),
      adjacentArticles(env, principal, article.id),
    ]);
    const neighbours = await localizeArticles(
      env,
      [adjacent.previous, adjacent.next].filter((summary) => summary !== null),
      i18n.code,
    );
    const pageUrl = new URL(localizedPath(`/articles/${article.id}`, language), env.SITE_URL).href;
    const adjacentLink = (summary: ArticleSummary | null) => {
      const localized = summary && neighbours.find(({ id }) => id === summary.id);
      if (!localized) return null;
      const edition =
        localized.editions[resolveLocale(Object.keys(localized.editions), i18n.code) ?? "zh"] ??
        localized.editions.zh;
      return { href: `/articles/${localized.id}`, title: edition.title };
    };
    return {
      compiled,
      context,
      editable: principal === "owner",
      embeds: compiled.deferredEmbeds.map((embed) => readEmbed(embed)),
      id: article.id,
      labels,
      lang: locale === "zh" ? "zh-CN" : locale,
      locale,
      next: adjacentLink(adjacent.next),
      outline: extractHeadings(markdownParser.parse(document.body)).filter(
        ({ depth }) => depth === 2 || depth === 3,
      ),
      previous: adjacentLink(adjacent.previous),
      returnHref,
      structuredData:
        article.visibility === "public"
          ? JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "BlogPosting",
                  headline: text.title,
                  description: text.summary,
                  url: pageUrl,
                  mainEntityOfPage: pageUrl,
                  inLanguage: locale === "zh" ? "zh-CN" : locale,
                  datePublished: article.createdAt,
                  dateModified: article.updatedAt,
                  keywords: article.tags,
                  image: socialImageUrl(article.id, article.contentHash),
                  author: {
                    "@type": "Person",
                    "@id": `${siteAuthorUrl}#person`,
                    name: siteAuthor,
                    url: siteAuthorUrl,
                  },
                },
                {
                  "@type": "BreadcrumbList",
                  itemListElement: [
                    {
                      "@type": "ListItem",
                      position: 1,
                      name: siteName,
                      item: new URL(localizedPath("/", language), env.SITE_URL).href,
                    },
                    { "@type": "ListItem", position: 2, name: text.title },
                  ],
                },
              ],
            }).replaceAll("<", "\\u003c")
          : null,
      title: text.title,
    };
  });

export const Route = createFileRoute("/articles/$id")({
  validateSearch: articlePageSearchSchema,
  loaderDeps: ({ search: { edit, from, locale } }) => ({ edit, from, locale }),
  staleTime: Infinity,
  preloadStaleTime: Infinity,
  loader: async ({ params, deps }) => {
    const [metadata, page] = await Promise.all([
      getArticleMetadataTags({ data: { id: params.id } }),
      getArticlePage({ data: { ...deps, id: params.id } }),
    ]);
    return { metadata, page };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { metadata } = loaderData;
    if (!metadata)
      return {
        meta: [
          { title: `Article not found · ${siteName}` },
          { name: "robots", content: "noindex, nofollow" },
        ],
      };
    return {
      meta: [
        { title: `${metadata.title} · ${siteName}` },
        { name: "description", content: metadata.summary },
        { name: "keywords", content: metadata.tags.join(",") },
        { name: "robots", content: "index, follow, max-image-preview:large" },
        { property: "og:title", content: metadata.title },
        { property: "og:description", content: metadata.summary },
        { property: "og:url", content: metadata.canonical },
        { property: "og:site_name", content: siteName },
        { property: "og:image", content: metadata.socialImage },
        { property: "og:image:type", content: "image/png" },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { property: "og:image:alt", content: metadata.title },
        { property: "og:type", content: "article" },
        { property: "article:author", content: siteAuthorUrl },
        ...metadata.tags.map((tag) => ({ property: "article:tag", content: tag })),
        { property: "article:published_time", content: metadata.createdAt },
        { property: "article:modified_time", content: metadata.updatedAt },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: metadata.title },
        { name: "twitter:description", content: metadata.summary },
        { name: "twitter:image", content: metadata.socialImage },
        { name: "twitter:image:alt", content: metadata.title },
      ],
      links: [
        { rel: "canonical", href: metadata.canonical },
        { rel: "alternate", type: "text/markdown", href: metadata.markdown },
        ...metadata.alternates.map((alternate) => ({ rel: "alternate", ...alternate })),
      ],
    };
  },
  component: ArticlePage,
});

function ArticlePage() {
  const { metadata, page } = Route.useLoaderData();
  const { photo } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { history } = useRouter();
  const i18n = useInterfaceI18n();
  const tags = metadata?.tags.map((tag) => <meta content={tag} key={tag} property="article:tag" />);
  if ("editor" in page) {
    const editorI18n = interfaceLocales.find((entry) => entry.code === page.editorLocale);
    if (!editorI18n) throw new Error("Editor interface locale is not registered");
    return (
      <div className="page-shell editor-page" data-article-id={page.editor.id}>
        {tags}
        <ArticleAddress id={page.editor.id} />
        <ArticleEditorShell
          article={page.editor}
          messages={editorI18n.messages.article}
          mode="edit"
        />
      </div>
    );
  }
  return (
    <div className="page-shell article-reading-page relative">
      {tags}
      <article
        className="mx-auto min-w-0 w-full max-w-(--article-measure)"
        id="article"
        data-article-id={page.id}
        lang={page.lang}
      >
        <div className="article-title-row">
          <ArticleHeader
            back={
              <ArticleReturnLink
                label={i18n.messages.article.previousPage}
                returnHref={page.returnHref}
              />
            }
            title={page.title}
          >
            <ArticleNavigationActions
              key={page.id}
              articleHref={`/articles/${page.id}`}
              edit={
                page.editable
                  ? { enabled: true, href: `/articles/${page.id}?edit=1${page.context}` }
                  : { enabled: false }
              }
              messages={i18n.messages.article}
            >
              <ThemeAction messages={i18n.messages.shell} />
              <BackToTop label={i18n.messages.article.backToTop} />
            </ArticleNavigationActions>
          </ArticleHeader>
        </div>
        <Markdown
          compiled={page.compiled}
          embeds={page.embeds}
          link={ArticleLink}
          labels={page.labels}
          structuredBlock={StructuredBlock}
          photo={photo}
          onPhotoChange={(next) => {
            if (next === null && history.canGoBack()) history.back();
            else
              void navigate({
                search: (search) => ({ ...search, photo: next }),
                replace: photo !== null,
                resetScroll: false,
              });
          }}
        />
        <ArticleAddress id={page.id} />
        <ArticlePager messages={i18n.messages.article} next={page.next} previous={page.previous} />
        {page.structuredData === null ? null : (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: page.structuredData }}
          />
        )}
        <ReferencePosition key={`${page.id}:${page.locale}`} />
        <ArticleOutline headings={page.outline} label={i18n.messages.article.contents} />
      </article>
      <AmbientMusic messages={i18n.messages.article} />
    </div>
  );
}
