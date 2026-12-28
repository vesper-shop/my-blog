import { sha256Hex } from "@my-blog/content";
import type { ElementContent } from "hast";
import { fromHtml } from "hast-util-from-html";
import { sanitize } from "hast-util-sanitize";
import { select, selectAll } from "hast-util-select";
import { toString } from "hast-util-to-string";
import { z } from "zod";
import {
  artifactElementSchema,
  momentPhotoSchema,
  type CardData,
  type TelegramText,
} from "@my-blog/markdown/embeds";

const repository = z.object({
  description: z.string().nullable(),
  language: z.string().nullable(),
  stargazers_count: z.number().int().nonnegative(),
  forks_count: z.number().int().nonnegative(),
  open_issues_count: z.number().int().nonnegative(),
  owner: z.object({
    avatar_url: z
      .url()
      .refine((value) => new URL(value).origin === "https://avatars.githubusercontent.com"),
  }),
});
const chart = z.object({
  chart: z.object({
    error: z.null(),
    result: z
      .array(
        z.object({
          meta: z.object({ shortName: z.string().optional(), currency: z.string().min(1) }),
          timestamp: z.array(z.number().int().nonnegative().max(253402300799)),
          indicators: z.object({
            quote: z
              .array(z.object({ close: z.array(z.number().nonnegative().nullable()) }))
              .min(1),
          }),
        }),
      )
      .min(1),
  }),
});

export class ProviderError extends Error {}

function repositoryCard(item: z.infer<typeof repository>): CardData {
  return {
    kind: "github",
    description: item.description === null ? "" : item.description,
    language: item.language === null ? "No primary language" : item.language,
    avatar: item.owner.avatar_url,
    stars: item.stargazers_count,
    forks: item.forks_count,
    issues: item.open_issues_count,
  };
}

export function publicLink(url: URL) {
  const host = url.hostname.replace(/\.$/u, "");
  return (
    ["http:", "https:"].includes(url.protocol) &&
    !url.username &&
    !url.password &&
    !url.port &&
    host.includes(".") &&
    !/^[\d.]+$/u.test(host) &&
    !host.includes(":") &&
    !/(^|\.)(localhost|local|internal|invalid|test)$/u.test(host)
  );
}

const linkCard = z.object({
  kind: z.literal("link"),
  url: z.url().refine((value) => publicLink(new URL(value))),
  title: z.string(),
  description: z.string(),
  site: z.string(),
  image: z
    .url()
    .refine((value) => publicLink(new URL(value)))
    .nullable(),
});

function parseLink(html: string, url: URL): Extract<CardData, { kind: "link" }> {
  const tree = fromHtml(html);
  const root = tree.children.find((node) => node.type === "element" && node.tagName === "html");
  if (root?.type !== "element") throw new ProviderError("Link HTML has no document");
  const head = root.children.find((node) => node.type === "element" && node.tagName === "head");
  if (head?.type !== "element") throw new ProviderError("Link HTML has no head");
  const tags = new Map<string, string>();
  let title = "";
  for (const node of head.children) {
    if (node.type !== "element") continue;
    if (node.tagName === "title")
      title = node.children
        .filter((child) => child.type === "text")
        .map((child) => child.value)
        .join("")
        .trim();
    if (node.tagName !== "meta") continue;
    const name = node.properties.property || node.properties.name;
    const content = node.properties.content;
    if (
      typeof name === "string" &&
      typeof content === "string" &&
      content.trim() &&
      !tags.has(name.toLowerCase())
    )
      tags.set(name.toLowerCase(), content.trim());
  }
  const image = tags.get("og:image");
  const imageUrl = image && URL.canParse(image, url) ? new URL(image, url) : null;
  return {
    kind: "link",
    url: url.href,
    title: tags.get("og:title") || title || url.hostname,
    description: tags.get("og:description") || tags.get("description") || "",
    site: tags.get("og:site_name") || url.hostname,
    image: imageUrl !== null && publicLink(imageUrl) ? imageUrl.href : null,
  };
}

const telegramCard = z.object({
  kind: z.literal("telegram"),
  channel: z.string().min(1),
  avatar: z
    .url()
    .refine((value) => publicLink(new URL(value)))
    .nullable(),
  text: z.array(
    z.discriminatedUnion("type", [
      z.object({ type: z.literal("text"), value: z.string() }),
      z.object({
        type: z.literal("link"),
        href: z.url().refine((value) => publicLink(new URL(value))),
        value: z.string(),
      }),
      z.object({ type: z.literal("break") }),
    ]),
  ),
  photos: z.array(z.url().refine((value) => publicLink(new URL(value)))),
  date: z.iso.datetime({ offset: true }),
  views: z.string().nullable(),
});

function telegramText(nodes: ElementContent[]): TelegramText[] {
  return nodes.flatMap((node): TelegramText[] => {
    if (node.type === "text") return [{ type: "text", value: node.value }];
    if (node.type !== "element" || ["script", "style"].includes(node.tagName)) return [];
    if (node.tagName === "br") return [{ type: "break" }];
    const href = node.properties.href;
    if (node.tagName === "a" && typeof href === "string" && URL.canParse(href)) {
      const url = new URL(href);
      if (publicLink(url)) return [{ type: "link", href: url.href, value: toString(node) }];
    }
    return telegramText(node.children);
  });
}

function parseTelegram(html: string): Extract<CardData, { kind: "telegram" }> {
  const tree = fromHtml(html);
  if (select(".tgme_widget_message_error", tree))
    throw new ProviderError("Telegram post is unavailable");
  const owner = select(".tgme_widget_message_owner_name", tree);
  const datetime = select(".tgme_widget_message_date time", tree)?.properties.dateTime;
  if (!owner || typeof datetime !== "string") throw new ProviderError("Telegram post is missing");
  const avatar = select(".tgme_widget_message_user_photo img", tree)?.properties.src;
  const views = select(".tgme_widget_message_views", tree);
  const text = select(".js-message_text", tree);
  return {
    kind: "telegram",
    channel: toString(owner).trim(),
    avatar: typeof avatar === "string" ? avatar : null,
    text: text ? telegramText(text.children) : [],
    photos: selectAll(
      ".tgme_widget_message_photo_wrap, .tgme_widget_message_video_thumb",
      tree,
    ).flatMap((node) => {
      const style = node.properties.style;
      const match = typeof style === "string" ? /url\('([^']+)'\)/u.exec(style) : null;
      return match?.[1] ? [match[1]] : [];
    }),
    date: datetime,
    views: views ? toString(views).trim() : null,
  };
}

const memoCard = z.object({
  content: artifactElementSchema,
  date: z.iso.datetime({ offset: true }),
});

function parseMemo(html: string, page: URL): z.infer<typeof memoCard> {
  const tree = fromHtml(html);
  const content = select("article .md-content", tree);
  const time = select("article time", tree);
  if (!content || !time) throw new ProviderError("Memo is missing");
  for (const { properties } of selectAll("[href], [src]", content))
    for (const name of ["href", "src"]) {
      const value = String(properties[name]);
      if (properties[name] && URL.canParse(value, page))
        properties[name] = new URL(value, page).href;
    }
  return memoCard.parse({ content: sanitize(content), date: time.properties.dateTime });
}

function stockCard(data: unknown, id: string): CardData {
  const item = chart.parse(data).chart.result[0];
  const quote = item?.indicators.quote[0];
  if (!item || !quote) throw new ProviderError("Stock chart is missing");
  const points = item.timestamp
    .flatMap((time, index) => {
      const price = quote.close[index];
      return price === null || price === undefined ? [] : [{ time, price }];
    })
    .sort((a, b) => a.time - b.time);
  if (points.length < 2) throw new ProviderError("Stock chart has fewer than two prices");
  return {
    kind: "stock",
    name: item.meta.shortName === undefined ? id : item.meta.shortName,
    currency: item.meta.currency,
    points,
  };
}

export type CardProvider = {
  cacheKey(id: string): string | Promise<string>;
  address(id: string): string;
  accept: string;
  redirects: boolean;
  contentTypes: readonly string[];
  headOnly: boolean;
  ttl: number;
  unavailable: string;
  parse(text: string, address: URL): unknown;
  render(data: unknown, id: string): CardData;
  rateLimit?: { matches(response: Response): boolean; message: string };
};

export const cardProviders = {
  github: {
    cacheKey: (id) => id.toLowerCase(),
    address: (id) => `https://api.github.com/repos/${id}`,
    accept: "application/json",
    redirects: true,
    contentTypes: [],
    headOnly: false,
    ttl: 86400,
    unavailable: "Repository details are unavailable. Open GitHub to view the repository.",
    parse: (text) => repository.parse(JSON.parse(text)),
    render: (data) => repositoryCard(repository.parse(data)),
    rateLimit: {
      matches: (response) =>
        response.status === 429 ||
        (response.status === 403 && response.headers.get("x-ratelimit-remaining") === "0"),
      message: "GitHub API rate limit reached. Please try again later.",
    },
  },
  stock: {
    cacheKey: (id) => id,
    address: (id) =>
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(id)}?range=1mo&interval=1d`,
    accept: "application/json",
    redirects: false,
    contentTypes: [],
    headOnly: false,
    ttl: 300,
    unavailable: "Stock prices are unavailable. Open Yahoo Finance to view the quote.",
    parse: (text) => JSON.parse(text),
    render: stockCard,
  },
  link: {
    cacheKey: sha256Hex,
    address: (id) => id,
    accept: "text/html, application/xhtml+xml",
    redirects: true,
    contentTypes: ["text/html", "application/xhtml+xml"],
    headOnly: true,
    ttl: 3600,
    unavailable: "Link preview is unavailable. Open the source to read the page.",
    parse: parseLink,
    render: (data) => linkCard.parse(data),
  },
  telegram: {
    cacheKey: (id) => id,
    address: (id) => `https://t.me/${id}?embed=1&mode=tme`,
    accept: "text/html",
    redirects: false,
    contentTypes: ["text/html"],
    headOnly: false,
    ttl: 3600,
    unavailable: "Telegram post is unavailable. Open Telegram to read the post.",
    parse: parseTelegram,
    render: (data) => telegramCard.parse(data),
  },
  memos: {
    cacheKey: (url) => url,
    address: (url) => url,
    accept: "text/html",
    redirects: false,
    contentTypes: ["text/html"],
    headOnly: false,
    ttl: 3600,
    unavailable: "This memo is unavailable. Open My Memos to read it.",
    parse: parseMemo,
    render: (data) => ({ kind: "memos", ...memoCard.parse(data) }),
  },
  moment: {
    cacheKey: (url) => url,
    address: (url) => url.replace("/?photo=", "/api/photos/"),
    accept: "application/json",
    redirects: false,
    contentTypes: ["application/json"],
    headOnly: false,
    ttl: 3600,
    unavailable: "This photo is unavailable. Open My Moment to view it.",
    parse: (text) => momentPhotoSchema.parse(JSON.parse(text)),
    render: (data) => ({ kind: "moment", ...momentPhotoSchema.parse(data) }),
  },
} satisfies Record<string, CardProvider>;

export type CardProviderKind = keyof typeof cardProviders;
