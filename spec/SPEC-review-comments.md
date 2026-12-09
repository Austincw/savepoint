# Spec: review-comments — V1

Status: APPROVED 2026-12-09 (open questions answered; voting changed to build both directions behind a flag). Module of `spec/capability-map.md`. No dependencies.

## Objective
Let signed-in users discuss a review: write a comment, reply one level deep, vote on comments,
and delete their own. Review authors and repliers get notified. Web first; the API is designed
so mobile can reuse it later.

Users: players reading reviews (viewers), review authors, commenters.
Success looks like: a conversation can happen under a public review, nobody can see or touch
private/deleted content they shouldn't, and abuse controls from the `safety` module can plug in
without reworking this one.

## Assumptions (correct me)
1. Only **public, non-deleted reviews** can be commented on (the author may also comment on their own).
2. Signed-in users only; signed-out visitors can read comments on public reviews.
3. Plain text only (no markdown, no HTML, no images); newlines kept. Links are not auto-linked in V1.
4. Top-level comments newest first; replies oldest first (conversation order).
5. Deleting a comment is a soft delete (`deletedAt`); a deleted comment that has replies shows "[deleted]" so threads keep their shape; with no replies it disappears.
6. No editing in V1 (delete and repost). Avoids edit-history/abuse questions.

## Reaction model (decided)
Replace the unused `CommentLike` table with `CommentVote { userId, commentId, value (-1 | 0 | 1), notifiedAt }` (0 = removed; the row is kept so the "first upvote" notification can only fire once per voter and comment; RLS deny-all so who voted stays private)
and a denormalized `Comment.score Int @default(0)` kept in sync in the same transaction.
**Both up and down votes are built.** A server flag `COMMENT_DOWNVOTES_ENABLED` controls whether
`-1` is accepted and whether the down arrow is shown. Default: ON in development/preview,
production default decided at launch (together with the `safety` module). Safeguards:
- No voting on your own comment; votes use the `writes` rate limiter.
- A score at or below -5 only collapses the comment behind a "show" click; it is never hidden permanently or deleted.
- Downvotes never create a notification; who voted is never exposed (only the score and your own vote).

## Additions found during planning (2026-12-09)
- There is no review page today (notifications already link to `/reviews/[id]`, which 404s), so this module adds a read-only `/reviews/[id]` page where threads live.
- Fixes the existing `REVIEW_LIKE` vs `REVIEW_LIKED` notification type mismatch in the like route.
- Production gating: feature flags `COMMENTS_ENABLED` and `COMMENT_DOWNVOTES_ENABLED` (default ON outside production, default OFF in production) so merging to `main` does not expose comments before the `safety` module exists.

## Tech Stack
Existing: Next.js 16 App Router, React 19, TypeScript, Prisma 7 (`@prisma/adapter-pg`), Zod 4, Upstash rate limiting, Vitest. No new dependencies.

## Commands
```
Dev:        pnpm dev                                   (from repo root)
Typecheck:  cd apps/web && /Users/awashington/Library/pnpm/pnpm exec tsc --noEmit
Lint:       cd apps/web && /Users/awashington/Library/pnpm/pnpm exec eslint
Test:       cd apps/web && /Users/awashington/Library/pnpm/pnpm exec vitest run
Build:      cd apps/web && /Users/awashington/Library/pnpm/pnpm exec next build
Migrate:    prisma migrate dev (dev), then migrate deploy against BOTH DBs (see CLAUDE.md)
```

## Project Structure
```
apps/web/prisma/schema.prisma            Comment.parentId/score, CommentVote (replaces CommentLike), enum value COMMENT_REPLIED
apps/web/prisma/migrations/              one migration (additive + table swap; CommentLike is unused)
apps/web/src/lib/comments.ts             pure rules: body validation, visibility, thread shaping (unit-tested)
apps/web/src/server/queries/comments.ts  cursor-paginated reads (top-level, replies)
apps/web/src/app/api/reviews/[id]/comments/route.ts   GET list, POST create
apps/web/src/app/api/comments/[id]/route.ts           DELETE
apps/web/src/app/api/comments/[id]/vote/route.ts      PUT vote
apps/web/src/components/review/comment-*.tsx          thread UI
```

## API contract (contract-first; mobile reuses it)
All errors: `{ error: string }`. Pagination: cursor (base64url Date) per project rule, never offset.

| Route | Auth | Request | Response |
|---|---|---|---|
| `GET /api/reviews/:id/comments?cursor&limit` | optional | | `{ data: Comment[], nextCursor? }` top-level comments, each with `replyCount` and the first 3 `replies` |
| `GET /api/comments/:id/replies?cursor&limit` | optional | | `{ data: Comment[], nextCursor? }` remaining replies, oldest first |
| `POST /api/reviews/:id/comments` | required | `{ body: string(1..1000, trimmed), parentId?: string }` | `201 { data: Comment }` |
| `DELETE /api/comments/:id` | author only | | `{ success: true }` |
| `PUT /api/comments/:id/vote` | required | `{ value: 0 \| 1 \| -1 }` (0 removes; -1 only if flag on) | `{ score, myVote }` |

`Comment = { id, body | null (if deleted), isDeleted, createdAt, score, myVote (-1|0|1, signed-in only), replyCount, author: { username, displayName, avatarUrl } }`

Rules:
- `parentId` must be a top-level comment on the same review; replying to a reply attaches to that reply's top-level parent (the UI prefixes the replied-to username).
- Comments on a private or deleted review: 404 for everyone except the review author (private) / nobody (deleted).
- Read APIs take an `excludeUserIds` argument internally so `safety` can hide blocked users without changing the contract.
- Rate limit: existing `writes` limiter on POST/DELETE/PUT; extra cap of 20 comments per user per hour.

## Notifications
- New comment on a review -> `REVIEW_COMMENTED` to the review author (not for their own comment).
- Reply -> new `COMMENT_REPLIED` to the author of the comment being replied to (not for self). The review author is not also notified about replies: a reply is a conversation between others.
- First upvote on a comment -> `COMMENT_LIKED` to its author (once per voter per comment; never for removed/re-added votes; never for downvotes).
- Sent through the existing `send-notification` job; failures never block the comment.

## Code Style
Follow the existing route pattern (auth, rate limit, ownership check returning 404, Zod at the boundary):
```ts
const user = await getSessionUser(req);
if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
const limited = await withRateLimit(req, "writes", user.id);
if (limited) return limited;
const comment = await prisma.comment.findUnique({ where: { id }, select: { userId: true } });
if (!comment || comment.userId !== user.id)
  return NextResponse.json({ error: "Comment not found." }, { status: 404 });
```
Business rules live in `lib/comments.ts` as pure functions so they can be unit-tested without a database.

## Testing Strategy
Vitest, tests beside source (`*.test.ts`), written first for new logic (selective TDD):
- `lib/comments.test.ts`: body validation (empty, whitespace, 1000/1001 chars), thread shaping (deleted-with-replies shows "[deleted]", deleted-without-replies hidden), reply-to-reply attaches to parent, visibility matrix (public / private / deleted review x author / other / signed-out).
- Route tests (mocked Prisma, like `reviews/[id]/like/route.test.ts`): 401 signed out, 404 on private review for others, only the author can delete, vote values (`-1` rejected while flag off, `0` removes, score stays consistent), notification rules (no self-notify, no duplicate to review author).
- Manual: one pass in the browser on the dev site (write, reply, vote, delete, private review).
No global coverage target.

## Boundaries
- Always: validate input with Zod; ownership/visibility checks on every route; cursor pagination; run lint + typecheck + tests before pushing; work on `development`, PR to `main`.
- Ask first: the schema migration before it is applied to production; turning downvotes on in production; adding any dependency; changing notification types beyond the one listed.
- Never: render comment bodies as HTML; expose private-review comments; hard-delete via the API; notify on self-actions; ship to production before `safety` (block/report) is ready.

## Success Criteria
1. A signed-in user can comment on a public review, reply once, vote, and delete their own comment; viewers see the thread, newest top-level first.
2. Commenting on a private/deleted review is refused for non-authors; its existing comments are not readable by others.
3. Review author and parent-comment author receive the right notifications, never for their own actions, never duplicated.
4. `-1` votes are rejected while the flag is off and accepted when on; self-votes are rejected; score always equals the sum of votes (tested).
5. Lint, typecheck, all tests, and build pass; CI green; migration applied to dev and prod DBs.
6. Security gate passes: no route lets a user act on another user's comment; no HTML injection; rate limits active.

## Out of Scope (Deferred)
- Editing comments (deferred: avoids edit-history/abuse design).
- Deciding the production default for downvotes (decided at launch with `safety`).
- Spoiler tags/filters and harsh-language filter (planned as their own moderation track).
- `@mentions` (module `mentions`), block/mute/report (module `safety`, required before production launch).
- Mobile screens; markdown/links/images; reactions beyond votes; sorting by score.

## Open Questions
None blocking. Answered 2026-12-09: voting model (both directions behind a flag), 1000-character limit, sort order, 20 comments/user/hour starting limit.
Anti-spam beyond that limit is a separate later module (see capability map).

## Decision log
- 2026-12-09 (owner): soft-deleted comments keep their text in the database indefinitely, for moderation. Hidden from every API response. Revisit before launch of the privacy policy or moderation tool.
