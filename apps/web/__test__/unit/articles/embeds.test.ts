import { enrichTweet } from "react-tweet";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { readEmbed } from "../../../src/articles/embeds";

const repositoryCache = vi.hoisted(() => ({
  get: vi.fn<(key: string) => Promise<string | null>>(async () => null),
  put: vi.fn<(key: string, value: string, options: { expirationTtl: number }) => Promise<void>>(
    async () => {},
  ),
}));

const articleRow = vi.hoisted(() => vi.fn());
const principal = vi.hoisted(() => vi.fn());
vi.mock("cloudflare:workers", () => ({
  env: { SITE_URL: "https://blog.kawa.ee", KNOWLEDGE_CACHE: repositoryCache },
}));
vi.mock("../../../src/auth/owner", () => ({ getPrincipal: principal }));
vi.mock("../../../src/articles/persistence/document", () => ({ getArticleRow: articleRow }));

afterEach(() => {
  vi.unstubAllGlobals();
  repositoryCache.get.mockReset();
  repositoryCache.get.mockResolvedValue(null);
  repositoryCache.put.mockReset();
  articleRow.mockReset();
  principal.mockReset();
});

it("renders repository metadata and aligns stock prices with their trading dates", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          description: "<script>not markup</script>",
          language: "Rust",
          stargazers_count: 1234,
          forks_count: 56,
          open_issues_count: 7,
          owner: { avatar_url: "https://avatars.githubusercontent.com/u/1" },
        }),
      ),
    )
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          chart: {
            error: null,
            result: [
              {
                meta: { shortName: "Apple", currency: "USD" },
                timestamp: [1788825600, 1788912000, 1788998400],
                indicators: { quote: [{ close: [100, null, 110] }] },
              },
            ],
          },
        }),
      ),
    );
  vi.stubGlobal("fetch", fetcher);
  const repo = await readEmbed({ kind: "github", repo: "owner/repo", align: "wide" });
  const stock = await readEmbed({ kind: "stock", code: "AAPL", align: "right" });
  const repoText = JSON.stringify(repo);
  expect(repoText).toContain("Stars 1,234");
  expect(repoText).toContain('"type":"text","value":"<script>not markup</script>"');
  expect(repoText).not.toContain('"tagName":"script"');
  const stockText = JSON.stringify(stock);
  expect(stockText).toContain("110.00 USD");
  expect(stockText).toContain("+10.00 (+10.00%)");
  expect(stockText).toContain('"tagName":"polyline"');
  expect(stockText).toContain("2026-09-08 — 2026-09-10");
});

it("shows provider failures instead of fabricating metadata or prices", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("limited", { status: 429 })));
  const result = await readEmbed({ kind: "stock", code: "AAPL", align: "wide" });
  const html = JSON.stringify(result);
  expect(html).toContain("Stock prices are unavailable");
  expect(html).toContain("https://finance.yahoo.com/quote/AAPL/");
  expect(html).not.toContain('"tagName":"polyline"');
  expect(repositoryCache.put).not.toHaveBeenCalled();
});

it("does not disguise unexpected implementation failures as unavailable data", async () => {
  const error = new Error("unexpected implementation failure");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(error));
  await expect(readEmbed({ kind: "github", repo: "owner/repo", align: "wide" })).rejects.toBe(
    error,
  );
});

it("renders OG metadata after redirects, preserving entities and relative images", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { location: "/posts/item" } }),
    )
    .mockResolvedValueOnce(
      new Response(
        `<head><title>Fallback</title>
      <meta property="og:title" content="Rust &amp; Markdown">
      <meta property="og:description" content="&lt;script&gt;plain text&lt;/script&gt;">
      <meta property="og:site_name" content="Example">
      <meta property="og:image" content="../cover.png">
      <meta property="og:url" content="javascript:alert(1)"></head>`,
        { headers: { "content-type": "text/html; charset=utf-8" } },
      ),
    );
  vi.stubGlobal("fetch", fetcher);
  const card = JSON.stringify(
    await readEmbed({ kind: "link", url: "https://example.com/start", align: "wide" }),
  );
  expect(card).toContain("Rust & Markdown");
  expect(card).toContain('"type":"text","value":"<script>plain text</script>"');
  expect(card).toContain("https://example.com/posts/item");
  expect(card).toContain("https://example.com/cover.png");
  expect(card).not.toContain("javascript:");
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it("uses page metadata when OG fields are absent and discards executable images", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        new Response(
          `<head><title>Page title</title><meta name="description" content="Summary"><meta property="og:image" content="javascript:alert(1)"></head>`,
          { headers: { "content-type": "text/html" } },
        ),
      ),
  );
  const card = JSON.stringify(
    await readEmbed({ kind: "link", url: "https://example.com/post", align: "wide" }),
  );
  expect(card).toContain("Page title");
  expect(card).toContain("Summary");
  expect(card).not.toContain('"tagName":"img"');
});

it("link preview from the head of a large page", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(`<head><title>Large page</title></head><body>${"text ".repeat(200_000)}`, {
          headers: { "content-type": "text/html" },
        }),
    ),
  );
  expect(
    JSON.stringify(
      await readEmbed({ kind: "link", url: "https://example.com/large", align: "wide" }),
    ),
  ).toContain("Large page");
});

it("unavailable card after a timeout inside the response", async () => {
  const body = new ReadableStream({
    pull: (controller) => controller.error(new DOMException("Timed out", "TimeoutError")),
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body, { headers: { "content-type": "text/html" } })),
  );
  expect(
    JSON.stringify(
      await readEmbed({ kind: "link", url: "https://example.com/slow", align: "wide" }),
    ),
  ).toContain("Link preview is unavailable");
});

it("rejects local links and redirects before fetching their destination", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValue(
      new Response(null, { status: 302, headers: { location: "http://127.0.0.1/private" } }),
    );
  vi.stubGlobal("fetch", fetcher);
  for (const url of [
    "http://127.0.0.1",
    "http://2130706433",
    "http://[::1]",
    "https://host.local",
    "https://user:pass@example.com",
  ]) {
    expect(JSON.stringify(await readEmbed({ kind: "link", url, align: "wide" }))).toContain(
      "Link preview is unavailable",
    );
  }
  expect(fetcher).not.toHaveBeenCalled();
  expect(
    JSON.stringify(await readEmbed({ kind: "link", url: "https://example.com", align: "wide" })),
  ).toContain("Link preview is unavailable");
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it("renders media without fetching it through the provider boundary", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  const result = await readEmbed({
    kind: "media",
    type: "video",
    src: "https://example.com/demo.mp4",
    poster: null,
    title: "Demo",
    caption: null,
    align: "wide",
  });
  expect(fetcher).not.toHaveBeenCalled();
  expect(JSON.stringify(result)).toContain('"src":"https://example.com/demo.mp4#t=0.001"');
  expect(JSON.stringify(result)).toContain('"controls":true');
});

it("resolves same-site URLs to authorized UUID links without a provider fetch", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  principal.mockResolvedValue("owner");
  articleRow.mockResolvedValue({
    id: "article-123",
    title: "Automatic title",
    summary: "Automatic summary",
  });
  const result = await readEmbed({
    kind: "articleList",
    align: "wide",
    urls: ["https://blog.kawa.ee/articles/article-123"],
  });
  expect(articleRow).toHaveBeenCalledWith(
    expect.objectContaining({ SITE_URL: "https://blog.kawa.ee" }),
    "owner",
    "article-123",
  );
  const text = JSON.stringify(result);
  expect(text).toContain('"href":"/articles/article-123"');
  expect(text).not.toContain('"target":"_blank"');
  expect(text).toContain('"type":"text","value":"Automatic title"');
  expect(fetcher).not.toHaveBeenCalled();
});

it("keeps missing or unauthorized article targets non-clickable", async () => {
  principal.mockResolvedValue("anonymous");
  articleRow.mockResolvedValue(undefined);
  const result = await readEmbed({
    kind: "articleList",
    align: "wide",
    urls: ["https://blog.kawa.ee/articles/private-id"],
  });
  expect(articleRow).toHaveBeenCalledWith(
    expect.objectContaining({ SITE_URL: "https://blog.kawa.ee" }),
    "anonymous",
    "private-id",
  );
  expect(JSON.stringify(result)).toContain("Article unavailable");
  expect(JSON.stringify(result)).not.toContain('"href"');
});

it.each([
  "https://example.com/story",
  "https://example.com/articles/real-slug",
  "https://example.com/articles/%FF",
  "https://blog.kawa.ee.example.com/articles/real-slug",
  "https://blog.kawa.ee/explore",
])("does not fetch or link unsupported article target %s", async (url) => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  const result = await readEmbed({ kind: "articleList", align: "narrow", urls: [url] });
  expect(fetcher).not.toHaveBeenCalled();
  expect(articleRow).not.toHaveBeenCalled();
  expect(JSON.stringify(result)).not.toContain('"href"');
  expect(JSON.stringify(result)).not.toContain(url);
});

it("resolves article-list URLs through authorized metadata and web routes", async () => {
  principal.mockResolvedValue("anonymous");
  articleRow
    .mockResolvedValueOnce({
      id: "article-456",
      title: "Readable article",
      summary: "Its description",
    })
    .mockResolvedValueOnce(undefined);
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  const tree = await readEmbed({
    kind: "articleList",
    align: "wide",
    urls: ["https://blog.kawa.ee/articles/real-slug", "https://blog.kawa.ee/articles/private-slug"],
  });
  const text = JSON.stringify(tree);
  expect(text).toContain("Readable article");
  expect(text).toContain("Its description");
  expect(text).toContain('"href":"/articles/article-456"');
  expect(text).not.toContain('"target":"_blank"');
  expect(text).not.toContain("private-slug");
  expect(text).toContain("Article unavailable");
  expect(fetcher).not.toHaveBeenCalled();
});

it("reports fetch transport failures but propagates TypeErrors outside the request boundary", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Network failure")));
  expect(
    JSON.stringify(
      await readEmbed({ kind: "link", url: "https://example.com/network", align: "left" }),
    ),
  ).toContain("Link preview is unavailable");
  const response = new Response("<html></html>");
  const error = new TypeError("Broken processing");
  vi.spyOn(response.headers, "get").mockImplementation(() => {
    throw error;
  });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
  await expect(
    readEmbed({ kind: "link", url: "https://example.com/processing", align: "narrow" }),
  ).rejects.toBe(error);
});

it("reuses public repository metadata and identifies GitHub rate limits without caching failures", async () => {
  const item = {
    description: "Repository",
    language: "Rust",
    stargazers_count: 1,
    forks_count: 0,
    open_issues_count: 0,
    owner: { avatar_url: "https://avatars.githubusercontent.com/u/1" },
  };
  const fetcher = vi
    .fn()
    .mockResolvedValue(
      new Response(JSON.stringify({ ...item, unused: "Provider metadata not needed by the card" })),
    );
  fetcher.mockResolvedValueOnce(
    new Response(null, {
      status: 301,
      headers: { location: "https://api.github.com/repositories/1" },
    }),
  );
  vi.stubGlobal("fetch", fetcher);
  await readEmbed({ kind: "github", repo: "owner/repo", align: "wide" });
  expect(repositoryCache.put).toHaveBeenCalledWith(
    "embed:github:owner/repo",
    JSON.stringify(item),
    { expirationTtl: 86400 },
  );
  repositoryCache.get.mockResolvedValue(JSON.stringify(item));
  expect(
    JSON.stringify(await readEmbed({ kind: "github", repo: "Owner/Repo", align: "wide" })),
  ).toContain("Repository");
  expect(fetcher).toHaveBeenCalledTimes(2);
  repositoryCache.get.mockResolvedValue(null);
  repositoryCache.put.mockClear();
  fetcher.mockResolvedValue(
    new Response("limited", { status: 403, headers: { "x-ratelimit-remaining": "0" } }),
  );
  expect(
    JSON.stringify(await readEmbed({ kind: "github", repo: "owner/repo", align: "wide" })),
  ).toContain("GitHub API rate limit reached");
  expect(repositoryCache.put).not.toHaveBeenCalled();
});

it("reuses validated link and stock responses across calls without caching failures", async () => {
  const stored = new Map<string, string>();
  repositoryCache.get.mockImplementation(async (key) => stored.get(key) ?? null);
  repositoryCache.put.mockImplementation(async (key, value) => {
    stored.set(key, value);
  });
  const fetcher = vi.fn().mockImplementation(
    async (url: string) =>
      new Response(
        url.includes("yahoo")
          ? JSON.stringify({
              chart: {
                error: null,
                result: [
                  {
                    meta: { shortName: "Apple", currency: "USD" },
                    timestamp: [1, 2],
                    indicators: { quote: [{ close: [10, 11] }] },
                  },
                ],
              },
            })
          : "<head><title>Cached link</title></head>",
        { headers: { "content-type": "text/html" } },
      ),
  );
  vi.stubGlobal("fetch", fetcher);
  for (let index = 0; index < 2; index++) {
    expect(
      JSON.stringify(
        await readEmbed({
          kind: "link",
          url: "https://example.com/cached?secret=not-in-key",
          align: "wide",
        }),
      ),
    ).toContain("Cached link");
    expect(
      JSON.stringify(await readEmbed({ kind: "stock", code: "CACHE", align: "wide" })),
    ).toContain("Apple");
  }
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect([...stored.keys()].some((key) => key.includes("secret"))).toBe(false);
  expect(repositoryCache.put).toHaveBeenCalledWith(
    expect.stringMatching(/^embed:link:[a-f0-9]{64}$/u),
    expect.any(String),
    { expirationTtl: 3600 },
  );
  expect(repositoryCache.put).toHaveBeenCalledWith("embed:stock:CACHE", expect.any(String), {
    expirationTtl: 300,
  });
});

const status = {
  type: "status",
  id: "12345",
  lang: "zh",
  created_timestamp: 1790292066,
  is_note_tweet: false,
  raw_text: {
    text: "R&amp;D 🚀 #tag $AAPL @someone https://t.co/link https://t.co/photo",
    display_text_range: [0, 47],
    facets: [
      { type: "hashtag", indices: [10, 14], original: "tag" },
      { type: "symbol", indices: [15, 20], original: "AAPL" },
      { type: "mention", indices: [21, 29], original: "someone", id: "7" },
      {
        type: "url",
        indices: [30, 47],
        original: "https://t.co/link",
        replacement: "http://example.com/full",
        display: "example.com/full",
      },
      {
        type: "media",
        indices: [48, 66],
        original: "https://t.co/photo",
        replacement: "https://x.com/example/status/12345/photo/1",
        display: "pic.x.com/photo",
      },
      { type: "bold", indices: [0, 7] },
    ],
  },
  author: {
    id: "1",
    name: "Example 作者",
    screen_name: "example",
    avatar_url: "https://pbs.twimg.com/profile_images/avatar.jpg",
    verification: { type: "individual" },
  },
  media: {
    all: [
      {
        type: "photo",
        url: "https://pbs.twimg.com/media/photo.jpg?name=orig",
        width: 1960,
        height: 1060,
        altText: "图",
      },
    ],
  },
};
const twitter = (id: string) =>
  readEmbed({ kind: "twitter", url: `https://x.com/example/status/${id}`, align: "wide" });
async function readTweet(value: object) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ status: value })),
  );
  const result = await twitter("12345");
  if (result.kind !== "tweet") throw new Error("Expected a tweet");
  return result.tweet;
}

it("tweet request and cache", async () => {
  const fetcher = vi.fn(async () => Response.json({ status }));
  vi.stubGlobal("fetch", fetcher);
  const card = await twitter("12345");
  expect(fetcher).toHaveBeenCalledExactlyOnceWith(
    "https://api.fxtwitter.com/2/status/12345",
    expect.objectContaining({ headers: { Accept: "application/json", "User-Agent": "my-blog" } }),
  );
  if (card.kind !== "tweet") throw new Error("Expected a tweet");
  const stored = JSON.stringify(card.tweet);
  expect(repositoryCache.put).toHaveBeenCalledExactlyOnceWith("embed:twitter:12345", stored, {
    expirationTtl: 604_800,
  });
});

it("tweet text and media", async () => {
  const post = enrichTweet(await readTweet(status));
  expect(post.created_at).toBe("2026-09-24T23:21:06.000Z");
  expect(post.entities.map(({ type, text }) => [type, text])).toEqual([
    ["text", "R&amp;D 🚀 "],
    ["hashtag", "#tag"],
    ["text", " "],
    ["symbol", "$AAPL"],
    ["text", " "],
    ["mention", "@someone"],
    ["text", " "],
    ["url", "example.com/full"],
  ]);
  expect(post.mediaDetails).toMatchObject([
    { type: "photo", ext_alt_text: "图", original_info: { width: 1960, height: 1060 } },
  ]);
  expect(post.user).toMatchObject({ is_blue_verified: true, profile_image_shape: "Circle" });
});

it("long tweet with media", async () => {
  const text = "长".repeat(400);
  const post = enrichTweet(
    await readTweet({
      ...status,
      is_note_tweet: true,
      raw_text: { ...status.raw_text, text, display_text_range: [0, 400] },
    }),
  );
  expect(post.entities.some(({ type }) => type === "media")).toBe(false);
  expect(post.display_text_range).toEqual([0, 400]);
  expect(post.mediaDetails).toHaveLength(1);
});

it.each([
  ["video", "video"],
  ["gif", "animated_gif"],
])("tweet %s", async (type, expected) => {
  const file = { container: "mp4", codec: "h264" };
  const item = {
    type,
    url: "https://video.twimg.com/best.mp4",
    thumbnail_url: "https://pbs.twimg.com/thumb.jpg",
    width: 720,
    height: 1280,
    formats: [
      { url: "https://video.twimg.com/list.m3u8", container: "m3u8" },
      { url: "https://video.twimg.com/hevc.mp4", container: "mp4", codec: "hevc" },
      { url: "https://video.twimg.com/plain.mp4", ...file },
      { url: "https://video.twimg.com/best.mp4", bitrate: 832000, ...file },
    ],
  };
  const { mediaDetails } = await readTweet({ ...status, media: { all: [item] } });
  expect(mediaDetails).toMatchObject([
    {
      type: expected,
      media_url_https: "https://pbs.twimg.com/thumb.jpg",
      video_info: {
        aspect_ratio: [720, 1280],
        variants: [
          { url: "https://video.twimg.com/plain.mp4", bitrate: 0 },
          { url: "https://video.twimg.com/best.mp4", bitrate: 832000 },
        ],
      },
    },
  ]);
});

it("quoted tweet", async () => {
  const author = { ...status.author, verification: { type: "organization" } };
  const quote = { ...status, id: "67890", lang: null, author };
  const tweet = await readTweet({ ...status, quote });
  expect(tweet.quoted_tweet).toMatchObject({
    id_str: "67890",
    lang: "und",
    user: { verified_type: "Business", profile_image_shape: "Square" },
  });
  expect(await readTweet({ ...status, quote: { type: "tombstone" } })).not.toHaveProperty(
    "quoted_tweet",
  );
});

it.each([
  ["missing", async () => Response.json({ code: 404, status: null }, { status: 404 })],
  ["invalid JSON", async () => new Response("<html>")],
  ["empty", async () => Response.json({ status: null })],
  [
    "unescaped markup",
    async () =>
      Response.json({
        status: { ...status, raw_text: { ...status.raw_text, text: "<img src=x onerror=x>" } },
      }),
  ],
  [
    "network failure",
    async () => {
      throw new TypeError("fetch failed");
    },
  ],
])("unavailable tweet: %s", async (_, answer) => {
  vi.stubGlobal("fetch", vi.fn(answer));
  const card = JSON.stringify(await twitter("12345"));
  expect(card).toContain("Post preview is unavailable");
  expect(card).toContain("https://x.com/example/status/12345");
  expect(repositoryCache.put).not.toHaveBeenCalled();
});

const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });
it.each([
  ["private redirect", async () => redirect("http://localhost/admin")],
  ["redirect loop", async () => redirect("https://example.com/again")],
  ["other content", async () => Response.json({})],
  [
    "oversized page",
    async () =>
      new Response("x".repeat(524289), { headers: { "content-type": "text/html; charset=utf-8" } }),
  ],
  [
    "timeout",
    async () => {
      throw new DOMException("Timed out", "TimeoutError");
    },
  ],
])("unavailable link: %s", async (_, answer) => {
  const fetcher = vi.fn(answer);
  vi.stubGlobal("fetch", fetcher);
  const card = await readEmbed({ kind: "link", url: "https://example.com/page", align: "wide" });
  expect(JSON.stringify(card)).toContain("unavailable");
  expect(fetcher.mock.calls.length).toBeLessThanOrEqual(6);
  expect(repositoryCache.put).not.toHaveBeenCalled();
});

it("renders public Telegram channel posts from the embed page", async () => {
  const page = `<!DOCTYPE html><html><body><div class="tgme_widget_message">
    <i class="tgme_widget_message_user_photo"><img src="https://cdn4.telesco.pe/file/avatar.jpg"></i>
    <a class="tgme_widget_message_owner_name" href="https://t.me/example"><span>Example 频道</span></a>
    <a class="tgme_widget_message_photo_wrap" style="width:400px;background-image:url('https://cdn4.telesco.pe/file/photo.jpg')"></a>
    <div class="tgme_widget_message_text js-message_text">第一行 <tg-emoji><i class="emoji"><b>⛔️</b></i></tg-emoji><br/><a href="https://example.com/read">read</a> <a href="javascript:alert(1)">bad</a><script>x</script></div>
    <span class="tgme_widget_message_views">1.2K</span>
    <a class="tgme_widget_message_date" href="https://t.me/example/42"><time datetime="2025-02-14T01:25:56+00:00">Feb 14</time></a>
  </div></body></html>`;
  const fetcher = vi
    .fn()
    .mockImplementationOnce(
      async () => new Response(page, { headers: { "content-type": "text/html; charset=utf-8" } }),
    )
    .mockImplementationOnce(
      async () =>
        new Response('<div class="tgme_widget_message_error">Post not found</div>', {
          headers: { "content-type": "text/html" },
        }),
    );
  vi.stubGlobal("fetch", fetcher);
  const card = JSON.stringify(
    await readEmbed({ kind: "telegram", url: "https://t.me/example/42", align: "wide" }),
  );
  expect(String(fetcher.mock.calls[0]?.[0])).toBe("https://t.me/example/42?embed=1&mode=tme");
  expect(card).toContain("Example 频道");
  expect(card).toContain(
    '{"type":"text","value":"第一行 "},{"type":"text","value":"⛔️"},{"type":"element","tagName":"br"',
  );
  expect(card).toContain("https://example.com/read");
  expect(card).toContain("https://cdn4.telesco.pe/file/photo.jpg");
  expect(card).toContain("1.2K views");
  expect(card).not.toMatch(/javascript:|"value":"x"/u);
  expect(repositoryCache.put).toHaveBeenCalledWith(
    "embed:telegram:example/42",
    expect.any(String),
    {
      expirationTtl: 3600,
    },
  );
  const missing = JSON.stringify(
    await readEmbed({ kind: "telegram", url: "https://t.me/example/43", align: "wide" }),
  );
  expect(missing).toContain("Telegram post is unavailable");
});

it("memo with its text, links and date", async () => {
  const fetcher = vi.fn(
    async () =>
      new Response(
        `<html><body><article><time datetime="2026-05-12T00:49:41.735Z">2026-05-12</time>
        <div class="md-content mt-3"><p>你好 <a href="/memo/2">next</a> <a href="javascript:alert(1)">bad</a></p>
        <img src="/api/photo.jpg" onerror="alert(1)"></div></article></body></html>`,
        { headers: { "content-type": "text/html" } },
      ),
  );
  vi.stubGlobal("fetch", fetcher);
  const card = JSON.stringify(
    await readEmbed({ kind: "memos", url: "https://memos.kawa.ee/memo/1", align: "wide" }),
  );
  expect(card).toContain("你好 ");
  expect(card).toContain("https://memos.kawa.ee/memo/2");
  expect(card).toContain("https://memos.kawa.ee/api/photo.jpg");
  expect(card).toContain("2026-05-12T00:49:41.735Z");
  expect(card).not.toMatch(/javascript:|onerror|md-content/iu);
});

it("photo with its title, story, place, time and camera", async () => {
  const fetcher = vi.fn(async () =>
    Response.json({
      photo: {
        title: "桥",
        description: "清晨的桥",
        width: 3000,
        height: 4000,
        geo: null,
        thumbnailUrl: "/api/photos/bridge/thumb?v=1",
      },
      facts: {
        place: "Bath",
        position: null,
        time: "June 17, 2026 at 10:20:00 AM",
        zone: null,
        camera: null,
        lens: null,
        settings: [],
        frame: "12.0 MP · 3:4",
      },
    }),
  );
  vi.stubGlobal("fetch", fetcher);
  const card = JSON.stringify(
    await readEmbed({ kind: "moment", url: "https://moment.kawa.ee/?photo=bridge", align: "wide" }),
  );
  expect(fetcher).toHaveBeenCalledWith(
    "https://moment.kawa.ee/api/photos/bridge",
    expect.anything(),
  );
  expect(card).toContain("https://moment.kawa.ee/api/photos/bridge/thumb?v=1");
  expect(card).toContain('"dataPortrait":true');
  for (const text of ["桥", "清晨的桥", "Bath · June 17, 2026 at 10:20:00 AM"])
    expect(card).toContain(`"value":"${text}"`);
});
