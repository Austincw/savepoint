# Tasks: mentions (spec/SPEC-mentions.md)

Order: rules first (tests first), then data, then comments, reviews, screens, type-ahead, gate.
Each task ends with tsc, eslint and the tests green. Dev database only until the PR; the owner runs the prod migration.

## Phase 1: Rules, settings and data
- [x] **M1 (M)** `lib/mentions.ts` (pure, tests first): `extractHandles(text)` (an `@` at the start or after a space/punctuation; 3 to 20 lowercase letters, digits or underscores; capitals accepted; emails, `@@x`, `a@b.com`, handles inside words are not mentions; first-appearance order, duplicates once, at most 20 candidates considered so lookups stay bounded) and `splitMentions(text, mentions)` (text and link pieces for display, matched by handle, case-insensitive; unrecognised `@names` stay text). Add `mentionsPerPost` (default 5, `SPAM_MENTIONS_PER_POST`, 1 to 20) to `lib/anti-spam-config.ts` with its fallback tests; add the row to `docs/anti-spam-settings.md`
- [x] **M2 (S)** Schema `CommentMention` and `ReviewMention` (id of the post + mentioned user id as the key, `handle`, `createdAt`, index on the mentioned user, cascade from post and user) + migration with RLS; apply to DEV only
- [x] **M3 (M)** `server/mentions/resolve.ts`: `resolveMentions({authorId, text, visible})` finds which handles are real people in ONE query, drops yourself, drops anyone blocked either way (one query via a new `getBlockedEitherWayIds(authorId, ids)` in `server/queries/safety.ts`), applies the cap, returns `{userId, handle, username}[]`; returns nothing when the post is not publicly visible (private review). Tests: unknown name, self, blocked either way, cap, private, case, duplicates, nothing queried when no `@` in the text

## Phase 2: Comments
- [x] **M4 (M)** Comment create/reply route: save the mention rows with the comment (never failing the post), then notify each mentioned person with type `MENTIONED` ("mentioned you in a comment on {game}", links to the comment) EXCEPT anyone this same action already notifies (review author on a top-level comment, parent author on a reply). Preferences, mutes and blocks are already enforced inside `createNotification`. Tests: one notification per person, no double ping, blocked and unknown names ignored, a failure in mentions never fails the comment, mentions count toward the existing comment limits
- [x] **M5 (S)** `ApiComment.mentions` (`{handle, username}[]`, current username, from the comment query) and `toApiComment` mapping; deleted comments show none; tests. Comment reads stay one query (include the mention rows and each person's username)
- [ ] **Checkpoint A**: all green; owner glance at the notification wording

## Phase 3: Reviews
- [x] **M6 (M)** Review save (website action and `/api/reviews`): after `saveReview`, sync mentions: add new ones, remove ones no longer in the text, notify ONLY newly added people ("mentioned you in a review of {game}", links to the review); making a review private removes its mentions and notifies nobody; unchanged edits notify nobody; a person is notified at most once per review even if the mention is removed and added back (a 90-day record in Redis); tests for create, edit adding, edit removing, edit unchanged, private, blocked
- [x] **M7 (S)** Review data (review page, game page, profile and list queries) includes `mentions`; the review-card and review page pass them down; tests on the mapping

## Phase 4: Screens
- [x] **M8 (M)** `MentionText` component (renders `splitMentions` pieces: plain text stays text, recognised names are links to `/users/<current username>`; never HTML); used in `comment-item`, `review-card` (full and clamped) and the review page; keeps whitespace and line breaks; component tests for rendering and escaping (`<script>` text stays text)
- [x] **M9 (S)** Notification list: mention rows show the right icon, text and link (check the existing page); deleted or private targets do not leave a dead link
- [x] **M10 (S)** Onboarding username page: "can't be changed for now" line beside the Continue button (and on the register form if it asks for a username); wording that stays true if renaming is added later
- [x] **Checkpoint B**: checked on dev over HTTP with the real database and server-rendered pages (comment with a mention, reply, review mention, edit, block, notification, rename-proof link, private, escaping): 21 of 21 passed. Not looked at in a browser; do that with Checkpoint C

## Phase 5: Type-ahead
- [x] **M11 (M)** `GET /api/users/mention-suggestions?q=` (signed in, rate limited, `q` 1 to 20 characters of the username alphabet): people you follow first, then others whose username starts with `q`; never yourself or anyone blocked either way; at most 6; returns only username, display name and avatar; tests incl. 401, validation, blocked, order
- [x] **M12 (M)** Type-ahead in the comment box, the review editor and the log window's review box (added 2026-12-25 at the owner's request): typing `@abc` at the cursor opens a list (arrow keys, Enter or Tab to pick, Escape to close, click/tap to pick); inserts `@username ` ; proper combobox/listbox accessibility; works at phone width; no request until a character follows the `@`; debounced and cancels stale requests
- [ ] **Checkpoint C**: browser click-through of type-ahead on dev (keyboard and touch-size), incl. the log window: Escape closes only the list, and the list is not cut off

## Phase 6: Gate
- [ ] **M13 (M)** Real-database run (mentions saved, edited, removed, blocked, private; a renamed user still linked), security gate (`docs/security-gate-mentions.md`: notification flooding, enumeration of usernames and of who blocked whom, injection in rendering), docs, patch-notes line
- [ ] **M14 (S)** PR `development` to `main`; owner runs the prod migration for M2 BEFORE merging; then sync development, update memory
