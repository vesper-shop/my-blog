# Content workflows

**Submit.** Local tools send finished semantic Markdown. REST accepts Chinese with optional English and Japanese; MCP and the browser accept Chinese. Frontmatter, safety, tags and edition structure are validated before anything is stored. If a supplied translation fails, the committed Chinese stays; retry against its current version.

**Edit.** The editor opens the entry language, or Chinese when that translation is missing or stale. Translations edit independently with shared tags read-only. Source sits beside a lazy preview from the article renderer, without embed enrichment. Save (⌘/Ctrl+S) commits content and visibility together and stays locked until the page reloads; failed saves and unsaved drafts are kept until the owner confirms leaving.

**Write.** One writer per article serializes mutations, each requiring the current content hash and updatedAt. Deletion hides the article before external cleanup, so a failure stays private and retryable. [Database](DATABASE.md) owns ordering; [API](API.md) owns credentials.

**Announce.** After a write, public articles outside `daily` are submitted to IndexNow in the background. A refusal is logged and never fails the write. The key file in `apps/web/public` proves the host and is not a secret.

Enrichment never rewrites stored Markdown. Cache, content and publication failures propagate instead of becoming empty success.
