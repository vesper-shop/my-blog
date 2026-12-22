---
name: read-blog
description: Find and read articles on blog.kawa.ee as Markdown. Use when asked about a topic, tag or article on this blog.
---

# Read the blog

1. Fetch `https://blog.kawa.ee/llms.txt`. It lists every public article with its Markdown link.
2. Pick articles by title and summary, then fetch `https://blog.kawa.ee/articles/<id>.md`. Add
   `?lang=en` or `?lang=ja` for a translation; Chinese is returned when there is none.
3. Cite `https://blog.kawa.ee/articles/<id>`, without `.md`.

Use `https://blog.kawa.ee/llms-full.txt` only when the task needs every article. Writing needs the
owner's token: see `https://blog.kawa.ee/auth.md`.
