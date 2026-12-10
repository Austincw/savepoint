# Security gate: safety (block, mute, report) (2026-12-10)

Scope: block/mute/report tables and API, enforcement in comments, votes, likes, follows and notifications,
the report scripts, and the safety screens.
Method: threat model (a hostile user tries to harass, probe who blocked them, spam reports, or read others' data;
a hostile report note tries to attack the owner's terminal), abuse cases written as tests, code walk, live checks
against the dev database, automated review of each commit (all findings fixed, see below).

## Result: PASS to merge. Comments may be switched on in production once this is merged and its migration applied.

| Area | Finding |
|---|---|
| Authentication | Every safety route returns 401 signed out. Settings pages redirect to login. |
| Authorization (IDOR) | Block/mute only ever write the signed-in user's own rows; the body cannot name a user. The blocks list returns only the caller's own. Reports can only target things the reporter may see (private/deleted items return the same 404 as missing ones); you cannot report yourself. |
| Silent blocks | A blocked person is never told: blocked attempts to comment, reply, vote, like or follow get the same "not found" as a missing item; the profile still shows Follow. Profile menus only reveal what the viewer did, never whether someone blocked them. |
| Input validation | Report type, reason, id length and note (500 chars) validated with a schema; extra fields (status, reporter) ignored. Block/mute caps of 1,000 each, self-block refused. |
| Injection / XSS | Prisma only, no raw SQL in this module. Report notes and snapshots are rendered as text in the app; the owner script escapes control characters, escape codes, line breaks and bidirectional overrides before printing (tested with a hostile note). |
| Abuse / DoS | Writes are rate limited; reports are limited to 10 per day per user; repeating a report never creates a second row (a handled or dismissed one is reopened instead). |
| Privacy | New tables have RLS enabled (deny by default). Deleting an account removes its blocks, mutes and reports it made. Reports keep a copy of what was reported so they stay meaningful if the author edits or deletes it. Reporters are never told the outcome; the reported person never learns who reported. |
| Secrets / dependencies | None in the diff. No new dependencies (only two script entries in package.json). |

## Fixed during the gate (found by automated review of each commit)
- Replying inside a thread started by someone who blocked you is refused (block checked against the thread's top-level author too).
- The web "like" action now enforces private, deleted and blocked reviews like the API route.
- Report script output is escaped (terminal injection); re-reporting after a dismissal reopens the report instead of being silently ignored.
- Earlier in this module: feeds fail closed for private/deleted reviews, private logs and private lists.

## Known limits (accepted for now)
- Existing notifications from someone you later block or mute stay in your list; only new ones are suppressed.
- A person blocked by a huge number of people produces a long exclusion list on comment reads (up to the number of blocks); fine at current scale, revisit if it grows.
- The 1,000-block cap is checked then written (not atomic), so two simultaneous requests could overshoot by one.
- Mentions, friends activity and discover-people must call the same helpers (`server/queries/safety.ts`) when built.
- No automatic action on reports (backlog: auto-flag a review as a spoiler after enough spoiler reports) and no moderation screen yet; use `pnpm reports:list` (docs/safety-reports.md).
- The mobile app has no block/report screens yet; the API is ready.
