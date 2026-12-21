import type { MediaDetails, Tweet, TweetBase } from "react-tweet/api";
import { z } from "zod";

const secureUrl = z.url({ protocol: /^https$/u });
const escapedText = z.string().regex(/^[^<]*$/u);
const indices = z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]);
const link = {
  indices,
  original: z.string(),
  replacement: z.url({ protocol: /^https?$/u }),
  display: escapedText,
};
const facetSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hashtag"), indices, original: z.string() }),
  z.object({ type: z.literal("symbol"), indices, original: z.string() }),
  z.object({ type: z.literal("mention"), indices, original: z.string(), id: z.string() }),
  z.object({ type: z.literal("url"), ...link }),
  z.object({ type: z.literal("media"), ...link }),
]);
const size = { width: z.number().positive(), height: z.number().positive() };
const video = {
  thumbnail_url: secureUrl,
  formats: z
    .array(
      z.object({
        url: secureUrl,
        bitrate: z.number().default(0),
        container: z.string().optional(),
        codec: z.string().optional(),
      }),
    )
    .transform((formats) =>
      formats.filter(({ container, codec }) => container === "mp4" && codec === "h264"),
    )
    .refine((formats) => formats.length > 0),
};
const mediaSchema = z
  .discriminatedUnion("type", [
    z.object({
      type: z.literal("photo"),
      url: secureUrl,
      altText: z.string().default("Image"),
      ...size,
    }),
    z.object({ type: z.literal("video"), ...video, ...size }),
    z.object({ type: z.literal("gif"), ...video, ...size }),
  ])
  .transform((item): MediaDetails => {
    const { width, height } = item;
    const fit = { w: width, h: height, resize: "fit" };
    const base = {
      display_url: "",
      expanded_url: "",
      url: "",
      indices: [0, 0] satisfies [number, number],
      ext_media_availability: { status: "Available" },
      ext_media_color: { palette: [] },
      original_info: { width, height, focus_rects: [] },
      sizes: { large: fit, medium: fit, small: fit, thumb: fit },
    };
    if (item.type === "photo")
      return { ...base, type: "photo", media_url_https: item.url, ext_alt_text: item.altText };
    return {
      ...base,
      type: item.type === "gif" ? "animated_gif" : "video",
      media_url_https: item.thumbnail_url,
      video_info: {
        aspect_ratio: [width, height],
        variants: item.formats.map(({ url, bitrate }) => ({
          url,
          bitrate,
          content_type: "video/mp4",
        })),
      },
    };
  });
const badges = {
  individual: { profile_image_shape: "Circle", is_blue_verified: true },
  organization: {
    profile_image_shape: "Square",
    is_blue_verified: false,
    verified_type: "Business",
  },
  government: {
    profile_image_shape: "Circle",
    is_blue_verified: false,
    verified_type: "Government",
  },
  none: { profile_image_shape: "Circle", is_blue_verified: false },
} satisfies Record<string, Partial<Tweet["user"]>>;
const statusSchema = z.object({
  type: z.literal("status"),
  id: z.string().min(1),
  lang: z.string().nullable(),
  created_timestamp: z.number().int().nonnegative(),
  is_note_tweet: z.boolean(),
  raw_text: z.object({
    text: escapedText,
    display_text_range: indices,
    facets: z.array(z.looseObject({ type: z.string() })),
  }),
  author: z.object({
    id: z.string(),
    name: z.string(),
    screen_name: z.string().min(1),
    avatar_url: secureUrl,
    verification: z.object({
      type: z.enum(["individual", "organization", "government"]).nullable(),
    }),
  }),
  media: z.object({ all: z.array(mediaSchema).default([]) }),
});
const responseSchema = z.object({
  status: statusSchema.extend({
    quote: z
      .discriminatedUnion("type", [statusSchema, z.object({ type: z.literal("tombstone") })])
      .default({ type: "tombstone" }),
  }),
});

function post(status: z.output<typeof statusSchema>) {
  const { author, raw_text: body } = status;
  const entities: Required<NonNullable<Tweet["entities"]>> = {
    hashtags: [],
    symbols: [],
    user_mentions: [],
    urls: [],
    media: [],
  };
  for (const value of body.facets) {
    const facet = facetSchema.safeParse(value);
    if (!facet.success) continue;
    const item = facet.data;
    const at = item.indices;
    if (item.type === "hashtag") entities.hashtags.push({ indices: at, text: item.original });
    else if (item.type === "symbol") entities.symbols.push({ indices: at, text: item.original });
    else if (item.type === "mention")
      entities.user_mentions.push({
        indices: at,
        id_str: item.id,
        name: item.original,
        screen_name: item.original,
      });
    else if (item.type === "url" || !status.is_note_tweet)
      entities[item.type === "url" ? "urls" : "media"].push({
        indices: at,
        url: item.original,
        expanded_url: item.replacement,
        display_url: item.display,
      });
  }
  return {
    id_str: status.id,
    lang: status.lang === null ? "und" : status.lang,
    created_at: new Date(status.created_timestamp * 1000).toISOString(),
    text: body.text,
    display_text_range: body.display_text_range,
    entities,
    mediaDetails: status.media.all,
    user: {
      id_str: author.id,
      name: author.name,
      screen_name: author.screen_name,
      profile_image_url_https: author.avatar_url,
      verified: false,
      ...badges[author.verification.type === null ? "none" : author.verification.type],
    },
    favorite_count: 0,
    edit_control: {
      edit_tweet_ids: [status.id],
      editable_until_msecs: "0",
      is_edit_eligible: false,
      edits_remaining: "0",
    },
    isEdited: false,
    isStaleEdit: false,
  } satisfies TweetBase & Partial<Tweet>;
}

export async function fetchTweet(id: string): Promise<Tweet | null> {
  let parsed;
  try {
    const response = await fetch(`https://api.fxtwitter.com/2/status/${id}`, {
      signal: AbortSignal.timeout(6000),
      headers: { Accept: "application/json", "User-Agent": "my-blog" },
    });
    if (!response.ok) return null;
    parsed = responseSchema.safeParse(await response.json());
  } catch (error) {
    if (error instanceof TypeError || error instanceof SyntaxError || error instanceof DOMException)
      return null;
    throw error;
  }
  if (!parsed.success) return null;
  const { status } = parsed.data;
  const { quote } = status;
  const tweet: Tweet = {
    ...post(status),
    __typename: "Tweet",
    conversation_count: 0,
    news_action_type: "conversation",
  };
  if (quote.type === "tombstone") return tweet;
  return {
    ...tweet,
    quoted_tweet: {
      ...post(quote),
      reply_count: 0,
      retweet_count: 0,
      self_thread: { id_str: quote.id },
    },
  };
}
