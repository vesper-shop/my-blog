import { articleLocaleSchema } from "@my-blog/content";
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { env } from "cloudflare:workers";

import { listArticles, localizeArticles } from "@/articles";
import { ArticleList } from "@/articles/components/article-list";
import { getPrincipal } from "@/auth/owner";
import { interfaceLocales, localizedAlternates, localizedPath } from "@/i18n/registry";
import { getInterfaceI18n } from "@/i18n/server";
import { useInterfaceI18n } from "@/i18n/client";
import { PageLayout } from "@/shell/page-layout";
import {
  siteAuthor,
  siteAuthorUrl,
  siteDescription,
  siteName,
  siteOrigin,
  siteRepository,
} from "@/shell/site";

const socialImage = new URL("/og-base.jpg", siteOrigin).href;

const getHome = createServerFn({ method: "GET" }).handler(async () => {
  const i18n = getInterfaceI18n();
  const page = await listArticles(env, await getPrincipal(), {
    cursor: undefined,
    limit: 100,
    tags: [],
    visibility: undefined,
  });
  return {
    alternates: localizedAlternates("/", articleLocaleSchema.options, env.SITE_URL),
    articles: await localizeArticles(env, page.articles, i18n.code),
    canonical: new URL(localizedPath("/", i18n.language), env.SITE_URL).href,
    structuredData: JSON.stringify({
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: siteName,
      description: siteDescription,
      url: new URL("/", env.SITE_URL).href,
      inLanguage: interfaceLocales.map(({ code }) => code),
      author: {
        "@type": "Person",
        "@id": `${siteAuthorUrl}#person`,
        name: siteAuthor,
        url: siteAuthorUrl,
      },
    }),
  };
});

export const Route = createFileRoute("/")({
  loader: () => getHome(),
  head: ({ loaderData }) => ({
    meta: [
      { title: siteName },
      { name: "baidu-site-verification", content: "codeva-im62LMqVuh" },
      { property: "og:title", content: siteName },
      { property: "og:description", content: siteDescription },
      ...(loaderData ? [{ property: "og:url", content: loaderData.canonical }] : []),
      { property: "og:site_name", content: siteName },
      { property: "og:type", content: "website" },
      { property: "og:image", content: socialImage },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: siteName },
      { name: "robots", content: "index, follow, max-image-preview:large" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: socialImage },
      { name: "twitter:title", content: siteName },
      { name: "twitter:description", content: siteDescription },
    ],
    links: loaderData
      ? [
          { rel: "canonical", href: loaderData.canonical },
          ...loaderData.alternates.map((alternate) => ({ rel: "alternate", ...alternate })),
        ]
      : [],
  }),
  component: HomePage,
});

function HomePage() {
  const { articles, structuredData } = Route.useLoaderData();
  const i18n = useInterfaceI18n();

  return (
    <PageLayout action={null} hideTitle title={i18n.messages.articles.title}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} />
      <ArticleList articles={articles} locale={i18n.code} empty={i18n.messages.articles.empty} />
      <footer className="home-footer">
        <a href="https://x.com/yiming9876" target="_blank" rel="noopener noreferrer">
          X
        </a>
        <a href="https://www.threads.com/@yiming0305" target="_blank" rel="noopener noreferrer">
          Threads
        </a>
        <a
          href="https://bsky.app/profile/yiming1234.bsky.social"
          target="_blank"
          rel="noopener noreferrer"
        >
          Bluesky
        </a>
        <a href="https://t.me/yiming9876" target="_blank" rel="noopener noreferrer">
          Telegram
        </a>
        <a href="https://design.kawa.ee" target="_blank" rel="noopener noreferrer">
          Design
        </a>
        <a href={localizedPath("/rss.xml", i18n.language)}>RSS</a>
        <a href={siteRepository} target="_blank" rel="noopener noreferrer">
          Source code
        </a>
      </footer>
    </PageLayout>
  );
}
