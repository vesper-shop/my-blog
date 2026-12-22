# Product

One personal blog turns writing into durable public articles. Home (`/`) lists them by creation time; Explore (`/explore`) searches by keyword or tag, keeps relevance order and is noindex. The owner authors from these surfaces; there is no dashboard.

Every submission starts public once its Chinese edition is stored. Only the owner may create, edit, publish, withdraw and delete.

Anonymous visibility governs everything machines read: RSS, sitemap, llms.txt, llms-full.txt, article Markdown, social metadata, structured data and IndexNow submissions, even when the owner is signed in. Article Markdown is served at `/articles/<id>.md` or through `Accept: text/markdown`; the home page answers the same header with `llms.txt`. Robots permits search and AI answers and states no position on training. To anonymous readers, missing and private articles return 404 and reveal no title, tag, timestamp or body.

Chinese is canonical, with optional English and Japanese editions; a missing translation shows Chinese. The interface language comes from `?lang=zh|en|ja`, which is then saved, then the saved choice, then Accept-Language, then Chinese. The language button saves the next language and drops `?lang`. Chinese pages keep the bare URL, which is also `x-default`; canonical URLs, `hreflang` and the sitemap name only existing editions. Each language has its own RSS feed, whose items keep the bare permalink as `guid`.

Tags are case-insensitive hierarchical paths: at most five per article and one new leaf per submission. Articles under `daily` stay out of search, feeds, the sitemap and IndexNow; lists show them only when filtered by that tag.

Multiple owners, comments, revisions and hosted generation are outside scope.
