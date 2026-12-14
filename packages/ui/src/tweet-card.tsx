import {
  enrichTweet,
  TweetBody,
  TweetContainer,
  TweetHeader,
  TweetMedia,
  QuotedTweet,
} from "react-tweet";
import type { Tweet } from "react-tweet/api";
import type { MarkdownEmbed } from "@my-blog/content";

import { postDateFormat } from "./markdown-embeds";
import { PostText, type PostTextLabels } from "./post-text";

export function TweetCard({
  tweet,
  align,
  labels,
}: {
  tweet: Tweet;
  align: MarkdownEmbed["align"];
  labels: PostTextLabels;
}) {
  const { note_tweet: _external, ...body } = tweet;
  const post = enrichTweet(body);
  const createdAt = new Date(post.created_at);
  const parts = Object.fromEntries(
    postDateFormat.formatToParts(createdAt).map(({ type, value }) => [type, value]),
  );
  const date = `${parts.hour}:${parts.minute} ${parts.dayPeriod} · ${parts.month} ${parts.day}, ${parts.year}`;
  return (
    <TweetContainer
      className={`not-prose markdown-embed markdown-embed-twitter markdown-embed-${align} tweet-card`}
    >
      <TweetHeader tweet={post} />
      <PostText labels={labels}>
        <TweetBody tweet={post} />
      </PostText>
      {post.mediaDetails?.length === 1 ? (
        post.mediaDetails.map(({ media_url_https: url, original_info: size }) => (
          <div key={url} style={{ maxWidth: `${(22 * size.width) / size.height}rem` }}>
            <TweetMedia tweet={post} />
          </div>
        ))
      ) : post.mediaDetails?.length ? (
        <TweetMedia tweet={post} />
      ) : null}
      {post.quoted_tweet ? <QuotedTweet tweet={post.quoted_tweet} /> : null}
      <footer className="tweet-card-date">
        <a aria-label={date} href={post.url} rel="noopener noreferrer" target="_blank">
          <time dateTime={createdAt.toISOString()}>{date}</time>
        </a>
      </footer>
    </TweetContainer>
  );
}
