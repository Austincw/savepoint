# Tasks: anti-spam foundation (spec/SPEC-anti-spam.md)

Order: tests first for each pure piece, then wiring. Each task ends with tsc, eslint and the tests green.

## Phase 1: Settings and rules (no behaviour change yet)
- [ ] **A1 (S)** `lib/anti-spam-config.ts`: defaults + env overrides (`SPAM_*`), safe parsing (non-numeric/out-of-range/blank falls back), master switch; tests for every fallback case
- [ ] **A2 (M)** `lib/content-check.ts` (pure): link counting (http(s), www., name.tld/path; not emails or "GOTY!!!"), new-account link ban, normalised repeat key; tests for each rule and false alarms (game titles, "pc.gg" style names, punctuation)
- [ ] **A3 (S)** `server/queries/content-guard.ts`: `guardContent({userId, text, kind})` loads account age and the user's recent same-kind text, runs A2, returns ok or a refusal with a rule name; logs rule names only; tests with mocked DB

## Phase 2: Rate limits on website actions
- [ ] **A4 (S)** Make limiter windows read from the config (writes per minute, creations per hour, comments per hour); new `creates` limiter (reviews + lists, 10/hour); config tests
- [ ] **A5 (M)** `guardAction(userId, kind)` helper for server actions (returns the standard "too fast" ActionResult); wire into follow, review like, list like, create/update/delete list, add/remove/reorder list entries, log game, create/delete review; a test per action (limit hit means nothing saved)
- [ ] **Checkpoint A**: all green; owner check on messages and numbers

## Phase 3: Content check wiring
- [ ] **A6 (M)** Wire `guardContent` into comment create and reply routes (before saving, no notification on refusal); route tests
- [ ] **A7 (M)** Wire into review create/edit (website action and `/api/reviews` routes) and list title/description (actions and `/api/lists`); tests including edit-with-unchanged-text not counted as a repeat of itself
- [ ] **A8 (S)** Show the refusal reason in the comment, review and list forms (existing error displays; check wording)

## Phase 4: Spoiler tags on comments
- [ ] **A9 (S)** Schema: `Comment.hasSpoilers Boolean @default(false)` + migration; apply to DEV only
- [ ] **A10 (M)** Accept `hasSpoilers` on create/reply (validated boolean), return it in `ApiComment` and `@savepoint/types`; tests
- [ ] **A11 (M)** UI: "Contains spoilers" checkbox on comment and reply boxes; spoiler comments show "Spoiler: click to reveal" (author sees it hidden too); keyboard accessible
- [ ] **Checkpoint B**: browser click-through on dev (rate limit message, link refusal, repeat refusal, spoiler reveal)

## Phase 5: Gate
- [ ] **A12 (M)** Real-database run (repeat detection, new-account rule), security gate (`docs/security-gate-anti-spam.md`), docs for the settings (`docs/anti-spam-settings.md`: every variable, default, effect)
- [ ] **A13 (S)** PR `development` to `main`; owner runs the prod migration for A9 BEFORE merging; then sync development; user patch-notes line
