# Product

One personal blog turns writing into durable public articles. Home (`/`) shows chronology by creation time; Explore (`/explore`) searches by keyword or tag. Removed list and Graph routes return not found. Search preserves relevance; anonymous article return links retain exploration context. Owner authoring uses existing surfaces; there is no dashboard.

Every submission starts public after canonical Chinese persistence succeeds. The allowed-email owner may create, edit, publish, withdraw and delete. Keyword search serves every session; no search material is stored.

RSS, llms.txt, sitemap and social metadata always use anonymous visibility, including requests from signed-in owners. They list public articles outside the `daily` hierarchy. Missing and private articles return HTTP 404 to anonymous readers; their titles, tags, timestamps and bodies never appear in anonymous outputs. Public article pages publish `BlogPosting` structured data; Explore result pages are noindex. Robots advertises the public sitemap.

Chinese is canonical, with optional English and Japanese editions. Interface language follows a `?lang=zh|en|ja` link, which also becomes the saved choice, then the saved choice, then browser Accept-Language preferences, then Chinese. The language button saves the next language and drops `?lang` from the address. Chinese pages keep the bare URL and translations add `?lang=en` or `?lang=ja`; page `hreflang` links, canonical URLs and the sitemap name only editions that exist, with the bare URL as `x-default`. RSS has one feed per language (`/rss.xml`, `/rss.xml?lang=en`, `/rss.xml?lang=ja`) whose items link to that language and keep the bare permalink as `guid`. Regional variants map to Chinese, English or Japanese; missing translations use Chinese. Tags are case-insensitive hierarchical paths: at most five per article and one new leaf per submission. Prefer existing tags. The `daily` hierarchy is absent from default lists and search; explicit filters can include it without bypassing visibility.

Multiple owners, comments, revisions and hosted generation are outside scope.
