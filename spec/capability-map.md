# Capability Map: Phase 7 — Social Features (web first)

Status: APPROVED 2026-12-09 (with the decisions below). Module specs follow in build order.

## Already built (not in scope)
Follow/unfollow, followers/following lists, activity feed (fan-out on read, Redis cache),
review likes, list likes, notifications (bell + page, push for mobile), profile pages.
Schema exists but has no API or UI: `Comment`, `CommentLike`, notification types
`REVIEW_COMMENTED`, `COMMENT_LIKED`, `MENTIONED`.

## Modules

| Module id | Responsibility | Depends on |
|---|---|---|
| review-comments | Threaded or flat comments on reviews; like a comment; delete own comment; comment notifications | — (data model exists) |
| notification-settings | Per-user control over which notifications are created and whether they also push (per type, per channel); the `/settings/notifications` page | review-comments |
| safety | Block and mute users; report a review/comment/user; blocked users' content hidden everywhere; rate limits and length caps | review-comments |
| mentions | `@username` in reviews and comments links to the profile and sends a `MENTIONED` notification | review-comments, safety (respect blocks) |
| friends-activity | "Friends who played / rated this" on a game page; "popular with people you follow" row | — (uses existing follows and logs) |
| discover-people | Suggested people to follow (mutual follows, similar taste); search users already exists | friends-activity |

Build order: review-comments → notification-settings → safety → mentions → friends-activity → discover-people

## Why this order
- `notification-settings` goes right after comments: comments add three notification types users cannot opt out of today, so it ships before comments go live in production.
- Comments are the biggest missing piece (schema and notification types already exist) and the first place users can interact with each other's words.
- `safety` comes straight after comments, before more social surface is added, because any place users can write to each other needs block/report. Ship these two together if possible.
- `mentions` needs both (it creates notifications from user text, so it must respect blocks).
- The last two read existing data, carry less risk, and can be reordered or cut.

## Cross-cutting rules (apply to every module)
- Web first; mobile follows only for larger updates (per your priority), but each module's API is designed contract-first so mobile can reuse it.
- Workflow per module: /spec → /plan → /build → /review; tests first where logic is new; `security-and-hardening` as a gate (ownership checks, validation, rate limits, private content never leaks); `api-and-interface-design` for the route contracts.
- All work on `development`, PR to `main` per module.

## Decisions (user, 2026-12-09)
1. Module list approved. Clubs are added to the plan as a later module (not in this phase's build order).
2. Comments: one level of replies. Spoiler filters and a harsh-language filter are planned later (language filter likely its own moderation track).
3. `safety` (block/report) is required before comments go live on production.
4. Reports are stored in the DB and reviewed by the owner; a moderation tool is a later discussion.
5. (2026-12-09) Added module `notification-settings` after `review-comments`: per-type, per-channel (in-app, push) preferences enforced in `createNotification`; email channel later when there is a domain.
6. Comment reactions: up/down votes with a single signed score; both built, behind a server flag (on in dev/preview, production default decided at launch). Anti-spam is its own later module.

## Questions (answered above)
1. Is the module list right? Anything you want added (e.g. direct messages, groups/clubs, game-night/co-op invites) or cut?
2. Comments: flat list or one level of replies? (I recommend one level of replies: simple to build, avoids deep-thread complexity.)
3. Should `safety` (block/report) be required before comments go live on production, or can comments ship first behind a quiet launch? (I recommend: required.)
4. Who reviews reports? With you as the only moderator, I'd store reports in the database and show them on an admin-only page; a full moderation UI is out of scope for now.

## Later modules (planned, not scheduled)
anti-spam (new-account throttles, duplicate/link detection, per-user and per-IP limits, shadow limits; the 20 comments/user/hour cap in review-comments is the starting point); clubs (groups with their own feed/discussion); spoiler filters on comments; harsh-language filter + moderation tool.

## Out of scope (deferred) for this phase
Direct messages, groups/clubs, email notification digests (no domain yet), mobile screens, recommendations (separate Phase 7 track).
