# Spec: safety (block, mute, report) — V1

Status: APPROVED 2026-12-10 (owner). Module of `spec/capability-map.md`. Depends on: review-comments, notification-settings.
Required before comments (`COMMENTS_ENABLED`) are switched on in production.

## Objective
Give every user control over who they interact with, and a way to flag content that breaks the rules,
so the comment feature (and later mentions and friends activity) can safely go live.

## Capabilities
1. **Block a user.** Two-way separation: neither of you can interact with the other, and you stop seeing each other's content in places where people interact.
2. **Mute a user.** One-way and quiet: you stop seeing their comments and receiving notifications from them. They are not affected and are not told.
3. **Report** a comment, a review, or a user, with a reason. Stored for the owner to review (no moderation tool in V1).
4. **Manage the list:** see who you blocked or muted, and undo it, in settings.

## Assumptions (correct me)
1. **Blocking is silent.** The blocked person is never told. Their attempts to comment, reply, vote, like or follow get a generic "can't do that" and nothing reaches the blocker.
2. **Blocking removes follows in both directions** and prevents new ones.
3. **What blocking hides:** comments and replies from the other person (to the blocker; the blocked person also no longer sees the blocker's comments), activity in feeds, and all notifications between the two. **What it does not hide:** public profiles, reviews and lists stay publicly viewable by everyone (like a logged-out visitor).
4. **Existing comments are kept for everyone else.** If A blocks B, B's comments stay visible to other users; A just doesn't see them.
5. **Mute scope (V1):** their comments and notifications only. Their reviews and feed activity are unaffected. (A fuller "mute from feed" can come later.)
6. **Reports** need sign-in, one report per user per item, reasons chosen from a fixed list plus optional details (500 chars), rate limited. The reported person is never notified and never learns who reported.
7. **Report reasons:** spam, harassment or hate, sexual content, spoiler without warning, other.
8. **How the owner reads reports in V1:** a command-line script that lists open reports with the content shown, and one that marks them handled. The real moderation tool is a later module.
9. Caps: you can have up to 1,000 blocks and 1,000 mutes; you cannot block or mute yourself.

## Data model (new tables, all with RLS enabled and no policies, like the other private tables)
- `UserBlock { blockerId, blockedId, createdAt }`, `@@id([blockerId, blockedId])`, `@@index([blockedId])`
- `UserMute { muterId, mutedId, createdAt }`, `@@id([muterId, mutedId])`
- `Report { id, reporterId, targetType (COMMENT | REVIEW | USER), targetId, reason, details?, status (OPEN | HANDLED | DISMISSED), createdAt, handledAt? }`, `@@unique([reporterId, targetType, targetId])`, `@@index([status, createdAt])`
- Deleting an account deletes its blocks, mutes and reports it made. Reports about a deleted target stay (for the record) but show the target as gone.

## API
- `PUT/DELETE /api/users/[username]/block`, `PUT/DELETE /api/users/[username]/mute`
- `GET /api/users/me/blocks` -> `{ blocked: [...], muted: [...] }` (username, display name, avatar only)
- `POST /api/reports` `{ targetType, targetId, reason, details? }` -> 201; 404 if the target is not viewable by the reporter; 409 style "already reported" is returned as success so reporters cannot probe
- Pure rules in `lib/safety.ts`; queries in `server/queries/safety.ts` (`getHiddenUserIds(viewerId)` = people I blocked + people who blocked me + people I muted)

## Where it is enforced (one rule each, all tested)
| Place | Rule |
|---|---|
| Comment lists and replies (reads) | exclude comments from hidden users |
| Create comment / reply / vote | refused if blocked either way (same generic error either way) |
| `createNotification` | skipped if blocked either way, or muted by the recipient |
| Follow | refused if blocked either way; blocking removes existing follows |
| Review like / list like | refused if blocked either way |
| Feed | covered by the follow rule: blocking removes follows and new ones are refused, so a blocked person's activity can no longer reach the feed |
| Later modules | `mentions` and `friends-activity` must call the same helpers |

## UI
- "..." menu on a comment: Report, Block user, Mute user (own comments: Delete as today)
- Profile page menu: Block, Mute, Report user
- Review page: Report review
- Settings, Privacy: "Blocked and muted" list with Unblock / Unmute
- Report dialog: reason choices, optional details, confirmation message

## Testing Strategy
Tests first for the pure rules (hidden set, either-way blocking, caps, report validation); route tests for each endpoint
(401, validation, own data only, idempotent repeat, cannot self-block); an enforcement test for every row in the table above;
a real-database check of the block/unblock/follow-removal flow and the comment filters; browser click-through of block, mute and report.

## Boundaries
- Always: validate everything; identical responses whether or not a block exists in the other direction; never reveal who blocked or reported whom.
- Ask first: the production migration; changing what a block hides; adding any automatic removal of content.
- Never: notify the blocked or reported person; expose report details to anyone but the owner; let a report delete anything automatically.

## Success Criteria
1. After A blocks B: neither sees the other's comments or feed activity, neither can comment, reply, vote, like or follow the other, no notifications pass between them, and any follow between them is gone.
2. After A mutes B: A sees no comments from B and gets no notifications from B; B notices nothing.
3. Unblocking or unmuting restores everything except the removed follows.
4. A report is stored once per reporter and item, with the content snapshot needed to judge it even if the author later deletes it.
5. The owner can list open reports and mark them handled from the command line.
6. Comments stay switched off in production until this module is merged and its migration applied.

## Out of Scope (Deferred)
Moderation tool and automatic actions (auto-hide after N reports, shadow bans, appeals); hiding public profiles from blocked users;
direct messages; blocking by device or IP; reporting lists or games; emailing reporters or reported users (no domain yet); spam and language filters.

## Decisions (owner, 2026-12-10)
1. Blocks are silent. 2. Mute stays comments + notifications only (fuller muting later). 3. A command-line script is enough to read reports in V1. 4. Report reasons stay as listed.

## Backlog (not V1)
- **Spoiler auto-flag:** when enough different users report a review as a spoiler, automatically set the review's `hasSpoilers` so it is hidden behind the spoiler warning, instead of a moderator handling it. Backend feature for later; the report data model already records the reason per report, and `Review.hasSpoilers` exists. Needs a threshold decision and a way for the author to contest it.
