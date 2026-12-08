# Sparkz of Courage coaching page: versions

Every version of the coaching page is kept here, so any of them can be brought back.

| File | What it is |
|---|---|
| `coaching/draft.html` | First draft |
| `coaching/v1.html` | Version 1, the one Brad liked (still says "BS") |
| `coaching/v2.html` | Version 2: "BS" removed, more language for people who feel stuck |
| `coaching/v3.html` | Version 3: v2 plus the brand brief (promise, Brad's story, client voices up front, "just a conversation" by every button) |

## How the live site keeps versions

The site runs on the Cloudflare Worker `sparkzofcourage`. Its files live in Workers KV under a numbered prefix, and the Worker's `SITE_VERSION` setting picks which one is live. Old prefixes are never deleted.

- Site version 11: v2 at `/coaching/` (live before this change)
- Site version 12: v3 at `/coaching/`, with v2 kept at `/coaching-v2/`, v1 at `/coaching-v1/` and the draft at `/coaching-draft/`

To roll back, set `SITE_VERSION` back to the earlier number (Cloudflare dashboard > Workers > sparkzofcourage > Settings > Variables).
