# Spec: notification-settings — V1

Status: DRAFT (to be reviewed before this module is planned; build after review-comments).
Module of `spec/capability-map.md`. Depends on: review-comments (adds the new notification types).

## Objective
Let each user choose which notifications they receive and through which channel, from
`/settings/notifications` (currently a "coming soon" placeholder). Defaults stay ON, so nobody
changes behavior unless they opt out.

## How notifications work today (for context)
Actions queue a `send-notification` job -> `createNotification()` writes a `Notification` row
(skips self-actions) and, if the recipient has an Expo push token, sends a push. The web bell
count is computed on each page render. No email, no preferences.

## Assumptions (correct me)
1. Two channels in V1: **in-app** (the bell and `/notifications` page) and **push** (mobile only for now). Email is added when there is a domain.
2. Granularity is **per notification type**, grouped in the UI: Follows (`NEW_FOLLOWER`), Likes (`REVIEW_LIKED`, `LIST_LIKED`, `COMMENT_LIKED`), Comments and replies (`REVIEW_COMMENTED`, `COMMENT_REPLIED`), Mentions (`MENTIONED`).
3. Turning off "in-app" means the notification row is **not created** (it is not just hidden), so it never counts toward the bell. Turning off "push" keeps the in-app row but sends no push.
4. The check lives in one place, `createNotification()`, so no route needs to change.
5. Settings are per user, apply to web and mobile alike, and take effect immediately for new notifications (past ones are untouched).

## Data model
`NotificationPreference { userId, type NotificationType, inApp Boolean @default(true), push Boolean @default(true), updatedAt }`,
`@@id([userId, type])`. A row exists only where the user changed something; no row = defaults (on).
RLS deny-all like `CommentVote`. Cascades with the user.

## API / UI
- `GET /api/users/me/notification-preferences` -> `{ data: { [type]: { inApp, push } } }` (all types, defaults filled in)
- `PUT /api/users/me/notification-preferences` `{ type, inApp?, push? }` (Zod: enum + booleans; writes limiter)
- Page `/settings/notifications`: grouped toggles with optimistic updates; mobile reuses the same API.

## Testing Strategy
Tests first: `lib/notification-preferences.ts` pure rules (defaults, merge, "should create row", "should push"),
`createNotification` tests (off -> no row, push off -> row but no push, defaults -> unchanged behavior, self-action still skipped),
route tests (401, validation, own data only). No global coverage target.

## Boundaries
- Always: validate the notification type against the enum; users can only read/write their own preferences.
- Ask first: the migration on production; adding the email channel; changing defaults away from "on".
- Never: let a preference suppress security-relevant messages (password reset etc. are emails, not notifications, and are out of scope here).

## Success Criteria
1. A user can switch any group off for in-app and/or push and the next matching event honors it.
2. Defaults are unchanged for users who never open the page.
3. `createNotification` is the only enforcement point and has tests for every branch.
4. Preferences are private (own data only) and survive sign-in on web and mobile.

## Out of Scope (Deferred)
Email channel and digests (no domain yet); muting a single review/thread; bundling "5 people liked this"; per-person muting (belongs to `safety`); quiet hours.

## Open Questions
1. Should "Likes" be one switch or separate switches for review/list/comment likes? (Recommended: one group switch in the UI, stored per type so it can be split later.)
