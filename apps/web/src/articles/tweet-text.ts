import type {
  HashtagEntity,
  MediaEntity,
  SymbolEntity,
  Tweet,
  UrlEntity,
  UserMentionEntity,
} from "react-tweet/api";
import { z } from "zod";

const indices = z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]);
const link = { indices, original: z.string(), replacement: z.string(), display: z.string() };
const facetSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hashtag"), indices, original: z.string() }),
  z.object({ type: z.literal("symbol"), indices, original: z.string() }),
  z.object({ type: z.literal("mention"), indices, original: z.string(), id: z.string() }),
  z.object({ type: z.literal("url"), ...link }),
  z.object({ type: z.literal("media"), ...link }),
]);
const statusSchema = z.object({
  tweet: z.object({
    is_note_tweet: z.literal(true),
    raw_text: z.object({
      text: z.string().min(1),
      display_text_range: indices,
      facets: z.array(z.unknown()),
    }),
  }),
});

export async function completeTweetText(tweet: Tweet): Promise<Tweet> {
  if (!tweet.note_tweet) return tweet;
  let parsed;
  try {
    const response = await fetch(`https://api.fxtwitter.com/status/${tweet.id_str}`, {
      signal: AbortSignal.timeout(6000),
      headers: { Accept: "application/json", "User-Agent": "my-blog" },
    });
    if (!response.ok) return tweet;
    parsed = statusSchema.safeParse(await response.json());
  } catch (error) {
    if (error instanceof TypeError || error instanceof SyntaxError || error instanceof DOMException)
      return tweet;
    throw error;
  }
  if (!parsed.success) return tweet;
  const status = parsed.data.tweet.raw_text;
  const hashtags: HashtagEntity[] = [];
  const symbols: SymbolEntity[] = [];
  const mentions: UserMentionEntity[] = [];
  const urls: UrlEntity[] = [];
  const media: MediaEntity[] = [];
  for (const value of status.facets) {
    const facet = facetSchema.safeParse(value);
    if (!facet.success) continue;
    const item = facet.data;
    if (item.type === "hashtag") hashtags.push({ indices: item.indices, text: item.original });
    else if (item.type === "symbol") symbols.push({ indices: item.indices, text: item.original });
    else if (item.type === "mention")
      mentions.push({
        indices: item.indices,
        id_str: item.id,
        name: item.original,
        screen_name: item.original,
      });
    else
      (item.type === "url" ? urls : media).push({
        indices: item.indices,
        url: item.original,
        expanded_url: item.replacement,
        display_url: item.display,
      });
  }
  const { note_tweet: _truncated, ...complete } = tweet;
  return {
    ...complete,
    text: status.text,
    display_text_range: status.display_text_range,
    entities: { hashtags, symbols, user_mentions: mentions, urls, media },
  };
}
