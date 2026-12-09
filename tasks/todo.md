# Tasks: review-comments

Legend: S = 1-2 files, M = 3-5 files. Verify with (from apps/web):
`pnpm exec vitest run <file>`, `pnpm exec tsc --noEmit`, `pnpm exec eslint`, `pnpm exec next build`.

## Phase 1: Foundation
- [x] **T1 (M): Review page + fix like-notification type**
  - Acceptance: `/reviews/[id]` renders the review (author, rating, text, game link, like button) for public reviews; 404 for deleted, and for private unless viewer is the author; `ReviewCard`'s "N comments" links to it; `api/reviews/[id]/like` sends `REVIEW_LIKED`.
  - Verify: route test asserts type `REVIEW_LIKED`; visibility test for the page query; manual: open a notification link.
  - Files: `app/(app)/reviews/[id]/page.tsx`, `server/queries/reviews.ts`, `components/review/review-card.tsx`, `app/api/reviews/[id]/like/route.ts` (+test)
- [x] **T2 (S): Feature flags**
  - Acceptance: `lib/feature-flags.ts` exports `commentsEnabled()` and `commentDownvotesEnabled()`; env `COMMENTS_ENABLED`/`COMMENT_DOWNVOTES_ENABLED` override; default on when `VERCEL_ENV !== "production"`, off in production.
  - Verify: unit tests for the default matrix (production/preview/local x env set/unset).
  - Files: `lib/feature-flags.ts` (+test), `.env.example`
- [x] **T3 (M): Schema migration (dev DB only)**
  - Acceptance: `Comment.parentId` (self relation), `Comment.score`, `CommentVote` replaces `CommentLike`, enum value `COMMENT_REPLIED`; indexes `[reviewId, parentId, createdAt]`; migration fails loudly if `CommentLike` has rows; applied to dev DB; client regenerated.
  - Verify: `prisma migrate deploy` on dev; `tsc` clean; build passes. **Ask before prod.**
  - Files: `prisma/schema.prisma`, `prisma/migrations/<ts>_comment_threads_votes/migration.sql`
- [x] **T4 (M): Pure comment rules** (tests first)
  - Acceptance: `lib/comments.ts`: `parseCommentBody` (trim, 1-1000), `canViewComments` / `canComment` visibility matrix, `resolveParent` (reply-to-reply attaches to top-level parent), `shapeThread` ("[deleted]" kept only when it has replies; collapsed flag at score <= -5), `applyVote` (self-vote rejected, -1 rejected when flag off, returns score delta).
  - Verify: `vitest run src/lib/comments.test.ts`.
  - Files: `lib/comments.ts`, `lib/comments.test.ts`

### Checkpoint A
- [x] Tests, typecheck, lint, build green; review page works on dev; migration applied to dev only. (2026-12-09, awaiting user go-ahead for Phase 2)

## Phase 2: API
- [x] **T5 (M): Read API**: `GET /api/reviews/:id/comments`, `GET /api/comments/:id/replies`
  - Acceptance: cursor-paginated, top-level newest first with `replyCount` + first 3 replies, replies oldest first; `myVote` for signed-in viewers; 404 per visibility rules; `excludeUserIds` parameter in the query layer; flag off -> 404.
  - Verify: route tests (public/private/deleted x author/other/signed-out, pagination, flag off).
  - Files: `server/queries/comments.ts`, two route files (+tests)
- [x] **T6 (M): Create API**: `POST /api/reviews/:id/comments`
  - Acceptance: Zod body, auth, `writes` limiter + 20/hour cap, review visibility, parent validation, 201 with comment; notifications `REVIEW_COMMENTED` / `COMMENT_REPLIED` (never self, never duplicated to the review author).
  - Verify: route tests incl. notification matrix and rate-limit rejection.
  - Files: `app/api/reviews/[id]/comments/route.ts` (+test), `server/queries/comments.ts`
- [x] **T7 (S): Delete API**: `DELETE /api/comments/:id`
  - Acceptance: author only (404 otherwise), soft delete, idempotent, body not returned afterward.
  - Verify: route tests (author/other/signed-out/already deleted).
  - Files: `app/api/comments/[id]/route.ts` (+test)
- [x] **T8 (M): Vote API**: `PUT /api/comments/:id/vote`
  - Acceptance: `{value: -1|0|1}`; `-1` rejected unless downvote flag on; self-vote 403; upsert vote and update `score` in one transaction; `COMMENT_LIKED` only on first upvote per voter/comment; visibility rules apply.
  - Verify: route tests; score == sum(votes) property test over random vote sequences.
  - Files: `app/api/comments/[id]/vote/route.ts` (+test), `lib/comments.ts`

### Checkpoint B
- [x] Full API covered by tests (252 total); create/reply/read/cascade and vote/concurrency verified against the dev database; lint/typecheck/build green. (2026-12-09, awaiting user go-ahead for Phase 3)

## Phase 3: UI
- [ ] **T9 (M): Thread UI (read-only)** on the review page
  - Acceptance: server-rendered top-level comments with replies, "load more replies"/"load more" buttons using the API cursors, "[deleted]" placeholder, collapsed low-score comments ("show"), nothing rendered when flag off, signed-out users can read.
  - Verify: component test for thread shaping render; manual on dev.
  - Files: `components/review/comment-thread.tsx`, `comment-item.tsx`, `app/(app)/reviews/[id]/page.tsx`
- [ ] **T10 (M): Composer, reply, delete**
  - Acceptance: signed-in composer with live character counter and error toasts; reply box one level; delete own comment with confirm; optimistic add; signed-out shows a sign-in prompt.
  - Verify: manual click-through; lint-clean (no setState-in-effect).
  - Files: `components/review/comment-composer.tsx`, `comment-item.tsx`, `comment-thread.tsx`
- [ ] **T11 (S): Vote buttons**
  - Acceptance: up arrow always (flag on), down arrow only when downvotes flag on; optimistic score; own comments disabled; signed-out prompts sign-in.
  - Verify: manual; flag-off view shows no down arrow.
  - Files: `components/review/comment-vote.tsx`, `comment-item.tsx`
- [ ] **T12 (S): Notification labels**
  - Acceptance: `COMMENT_REPLIED` icon/label on the notifications page; links open the review page.
  - Verify: manual with a seeded notification.
  - Files: `app/(app)/notifications/page.tsx`

### Checkpoint C
- [ ] Click-through on the dev site: comment, reply, vote, delete, private review, signed-out view, flags off.

## Phase 4: Gate and ship
- [ ] **T13 (M): Security gate, docs, PR**
  - Acceptance: security-and-hardening checklist run on the new routes (ownership, validation, rate limits, no HTML rendering, private leakage); code-review pass; CLAUDE.md/docs updated; spec updated with the review page and flags; PR to `main` with production flags OFF and a note about the manual prod migration.
  - Verify: CI green; audit doc `docs/security-audit-*.md` appended; **you approve before the prod migration and merge.**
  - Files: `docs/`, `spec/SPEC-review-comments.md`, `CLAUDE.md`

### Checkpoint D (done)
- [ ] All spec success criteria met; PR reviewed by you; prod migration applied; comments stay hidden in production until `safety` ships.
