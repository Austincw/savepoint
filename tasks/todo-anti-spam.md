# Tasks: anti-spam foundation (spec/SPEC-anti-spam.md)

Order: tests first for each pure piece, then wiring. Each task ends with tsc, eslint and the tests green.

## Phase 1: Settings and rules (no behaviour change yet)
- [x] **A1 (S)** `lib/anti-spam-config.ts`: defaults + env overrides (`SPAM_*`), safe parsing (non-numeric/out-of-range/blank falls back), master switch; tests for every fallback case
- [x] **A2 (M)** `lib/content-check.ts` (pure): link counting (http(s), www., name.tld/path; not emails or "GOTY!!!"), new-account link ban, normalised repeat key; tests for each rule and false alarms (game titles, "pc.gg" style names, punctuation)
- [x] **A3 (S)** `server/queries/content-guard.ts`: `guardContent` (account age + a hashed-text record in Redis for repeats, so deleted/edited/hard-deleted posts still count) and `rememberContent` (call after saving, also after an edit); logs rule names only; tests with mocked DB and Redis

## Phase 2: Rate limits on website actions
- [x] **A4 (S)** Make limiter windows read from the config (writes per minute, creations per hour, comments per hour); new `creates` limiter (reviews + lists, 10/hour); config tests
- [x] **A5 (M)** `guardAction(userId, kind)` helper for server actions (returns the standard "too fast" ActionResult); wire into follow, review like, list like, create/update/delete list, add/remove/reorder list entries, log game, create/delete review; a test per action (limit hit means nothing saved)
- [ ] **Checkpoint A**: all green; owner check on messages and numbers

## Phase 3: Content check wiring
- [x] **A6 (M)** Wire `guardContent` before saving and `rememberContent` after, into comment create and reply routes (no notification on refusal); route tests
- [x] **A7 (M)** Wire into review create/edit (website action and `/api/reviews` routes) and list title/description (actions and `/api/lists`); pass `previousText` on edits (unchanged text is not a repeat of itself) and call `rememberContent` after create and after an edit that changed the text; tests
- [x] **A8 (S)** Show the refusal reason in the comment, review and list forms (existing error displays; check wording)

## Phase 4: Spoiler tags on comments
- [x] **A9 (S)** Schema: `Comment.hasSpoilers Boolean @default(false)` + migration; apply to DEV only
- [x] **A10 (M)** Accept `hasSpoilers` on create/reply (validated boolean), return it in `ApiComment` (comments have no shared type in `@savepoint/types`); tests
- [x] **A11 (M)** UI: "Contains spoilers" checkbox on comment and reply boxes; spoiler comments show "Spoiler: click to reveal" (author sees it hidden too); keyboard accessible
- [x] **Checkpoint B**: browser click-through on dev (rate limit message, link refusal, repeat refusal, spoiler reveal)

## Phase 5: Gate
- [x] **A12 (M)** Real-database run (repeat detection, new-account rule), security gate (`docs/security-gate-anti-spam.md`), docs for the settings (`docs/anti-spam-settings.md`: every variable, default, effect)
- [ ] **A13 (S)** PR `development` to `main`; owner runs the prod migration for A9 BEFORE merging; then sync development; user patch-notes line

## Follow-ups from automated review of A6-A8 (to do before the gate, A12)
- [x] **F1 (S)** Private to public: pass the previous text only when the earlier version was already public (lists: `existing.isPublic`; reviews: select `isPrivate`), so making a private item public is checked for repeats; tests with a repeat already recorded
- [x] **F2 (M)** Reserve the repeat hash atomically before saving (`SET NX EX`), treat a failed reservation as a repeat, release it if the save fails; keeps the unchanged-edit exemption; replaces check-then-remember for comments, reviews, lists
- [x] **F3 (S)** List edits: make the write conditional on the checked snapshot (updateMany on id, owner, title, description, isPublic; 409 when nothing matched) in both PATCH /api/lists/[id] and updateList
