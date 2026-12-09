# Security gate: review-comments (2026-12-09)

Scope: comment threads, replies, votes, notifications, review page, and the review/rating/feed changes made alongside.
Method: threat model (trust boundaries: 5 comment routes, session cookie + mobile Bearer, review visibility, notification links), abuse cases, code walk, dependency audit, live checks against the dev database.

## Result: PASS to merge with production flags OFF

| Area | Finding |
|---|---|
| Authentication | Every write route returns 401 signed out; reads use the optional session. Flag off -> 404 everywhere. |
| Authorization (IDOR) | Delete is author-only (404 otherwise). Votes/replies/reads on a private or deleted review return the same 404 as "missing". Replying to a comment on another review or a deleted comment is refused. Own-comment votes refused (403). |
| Input validation | Body 1-1000 chars, string `parentId`, vote value in {-1,0,1} (downvote refused while flag off), JSON errors 400, cursor validated, page size clamped to 50. DB CHECK on vote value. |
| Injection / XSS | Prisma only (one parameterised `FOR UPDATE` raw query). Comment text rendered by React as text; verified in a browser that `<b>` stays literal. No `dangerouslySetInnerHTML`. |
| Data exposure | `toApiComment` whitelists fields; deleted comments return null body and author; no emails or internal ids beyond comment/user display fields. |
| Abuse / DoS | writes limiter + 20 comments/user/hour; votes on the writes limiter; reads on the api limiter; vote row lock prevents score drift (verified with concurrent requests). |
| Privacy | New tables have RLS enabled (deny by default). Account deletion cascades comments and votes. Soft-deleted comment text is kept for moderation: retention period still to be decided (open question for the owner). |
| Secrets | None in the diff. Flags documented in `.env.example` with no values. |
| Dependencies | `pnpm audit --prod` reports advisories only through the Prisma CLI dev tooling (`@prisma/dev`, hono, mysql2, lodash, effect) and `resend>svix>uuid`. None are loaded by the web runtime and none come from this feature. Deferred: re-check when Prisma and Resend are next upgraded (review by 2027-01-09). |

## Fixed during the gate (found by automated review)
- Private/deleted reviews, private logs and private lists no longer appear in feeds; the filter fails closed per activity type; cached feeds are cleared on change (web and mobile routes).
- Mobile `/api/logs` and `/api/lists` now behave like the web actions.

## Known limits (accepted for now; belong to later modules)
- No block/report yet: `safety` module must ship before comments are switched on in production.
- A user can trigger first-upvote notifications on many comments (bounded by the writes limiter); per-user mute/block and notification preferences address this.
- No spam/language/spoiler filters (planned modules).
