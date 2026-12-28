# Content contract

Chinese is canonical; translations require its hash. Frontmatter: `title`, `summary`, `tags`. `/articles/{uuid}` supports GFM, math, callouts, footnotes, anchors, Mermaid, Vega and Canvas; invalid blocks show source.

Callouts follow GitHub/Obsidian syntax through `rehype-callouts` (Obsidian types): `> [!TYPE] Optional title`, with `+`/`-` after the type for an open/collapsed foldable callout. GitHub-style `<details>` / `<summary>` HTML blocks (optional `open`, nesting allowed) fold too; summary and inline body are plain text, and submission rejects all other raw HTML. Rendering parses raw HTML with `rehype-raw` before `rehype-sanitize`, so stored bodies only keep sanitized markup. `[!QA]` aliases `question` and `[!NOTICE]` aliases `info`. `==text==` highlights and `=r=text==` colours it (`remark-flexible-markers`; styled keys b, g, r, x). Standalone images become figures captioned by title or alt; consecutive standalone images form one gallery: 2–6 stack as cards, 7+ form a grid. Obsidian alt modifiers apply to standalone images: `![alt|300](src)` or `|300x200` sizes, `|blur` hides behind a reveal button. Plain-text `%%comments%%` never render (code keeps them), and `[[id#Heading|label]]` / `[[#Heading]]` link to heading anchors.

## Dialects

`embed:<kind>` validates fields. `align`: wide, narrow, left or right.

| Kind         | Required content                           |
| ------------ | ------------------------------------------ |
| github       | `repo: owner/name`                         |
| twitter      | `url: https://x.com/handle/status/id`      |
| telegram     | `url: https://t.me/channel/id`             |
| memos        | `url: https://memos.kawa.ee/memo/id`       |
| moment       | `url: https://moment.kawa.ee/?photo=id`    |
| stock        | `code: AAPL`                               |
| link         | `url`                                      |
| article      | 1–50 same-site URLs, optional `url:`       |
| media        | `type: audio` or `video`, `src`            |
| architecture | `flowchart LR` or sanitized SVG            |
| storyboard   | `title`, repeated `step`, or sanitized SVG |
| quote        | `author`, `---`, text                      |
| diff         | `title`, `---`, unified diff               |
| annotation   | `mark`, `note`, `---`, plain text          |

Normalize HTTPS X/Twitter URLs. `react-tweet` renders native tweet cards from the keyless FxEmbed status API, which supplies full text, entities, media and quoted posts; X’s syndication endpoint refuses servers. Text must arrive HTML-escaped, or the card is unavailable. Telegram accepts public channel posts (`t.me` or `telegram.me`, optional `/s/`) normalized to `https://t.me/channel/id`; the card reads the public `?embed=1&mode=tme` page for channel, avatar, text links, photos, date and views. A memo card shows the whole memo from its public page, sanitized; a photo card shows the picture with the title, story, place, time and camera from Moment’s API. Both also accept the `you-find.me` addresses. Send JSON Accept/User-Agent. Stocks cache five minutes, repositories a day, X posts a week and other cards an hour. Failures never cache. Article references deduplicate authorized metadata and preserve anchors. Annotations require one mark; optional `color`/`url` style/link notes.

## Source editing

Source is authoritative. The editor preview uses the article compiler, so every dialect renders; network-backed embeds show their static cards. Examples use outer/closed triple fences. Shortcodes follow [Stickers](STICKERS.md).
