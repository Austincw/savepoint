# Implementation Plan: review-comments (Phase 7, module 1)

Source spec: `spec/SPEC-review-comments.md` (approved 2026-12-09). Capability map: `spec/capability-map.md`.
Tasks tracked in `tasks/todo.md`.

## Overview
Comments with one level of replies and up/down votes on reviews, on a new review page. Web first,
contract-first API (mobile reuses later). Not visible in production until the `safety` module
ships, enforced by a feature flag.

## What the code review found (changes to the spec's assumptions)
1. **No review page exists.** Notifications already link to `/reviews/[id]` (404 today) and `ReviewCard`
   only shows a "N comments" label. Threads need a home, so Task 1 adds a read-only `/reviews/[id]` page.
2. **Existing bug:** `api/reviews/[id]/like` enqueues type `"REVIEW_LIKE"` but the enum value is
   `REVIEW_LIKED`, so like notifications cannot be created. Fixed in Task 1 (small, tested), since
   comment notifications reuse the same path.
3. **Production gating:** merging to `main` deploys to production, but comments must not go live
   there before block/report exists. Add flags `COMMENTS_ENABLED` and `COMMENT_DOWNVOTES_ENABLED`
   (Task 2): default ON for development/preview/local, default OFF in production unless the env var is set.
   When off: comment routes return 404 and the UI renders nothing.

## Architecture Decisions
- Business rules (validation, visibility, thread shaping, vote math) are pure functions in `lib/comments.ts`, tested without a DB.
- Vote math: `score` is denormalized on `Comment` and updated in the same transaction as the vote row. A test asserts score == sum(votes).
- Reads take an `excludeUserIds` parameter (empty for now) so `safety` can hide blocked users with no contract change.
- Comment notifications go through the existing `send-notification` job; failures never fail the request.
- Pagination reuses `lib/pagination.ts` cursors (Date cursor for top-level/replies).
- Single migration. `CommentLike` has no code references; migration asserts it is empty before dropping.

## Dependency graph
```
T1 review page + notif-type fix ──────────────────────────────┐
T2 flags ─┐                                                    │
T3 migration ─┴─ T4 rules(lib) ─ T5 read API ─ T6 POST ─ T7 DELETE ─ T8 vote
                                     │                              │
                                     └── T9 thread UI (read) ─ T10 composer/reply/delete UI ─ T11 vote UI
                                                                      T12 notifications page labels
                                                                                  T13 gate + docs + PR
```

## Phases and checkpoints
1. **Foundation** (T1-T4): review page, flags, migration, pure rules. *Checkpoint A:* build/tests green; review page works; migration applied to the dev DB only.
2. **API** (T5-T8): read, create, delete, vote. *Checkpoint B:* full API exercised by tests; manual curl-style pass on dev.
3. **UI** (T9-T12): thread, composer, votes, notification labels. *Checkpoint C:* click-through on the dev site.
4. **Gate** (T13): security-and-hardening checklist + code-review, docs, PR. *Checkpoint D:* you review the PR; prod migration applied before merge (ask first).

## Risks and mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Comments reach production before block/report exists | High | Flag default OFF in production (T2); PR description says so; production flag flip is a separate, explicit step |
| Migration on prod DB | High | Additive plus unused-table swap; assert `CommentLike` empty; you run it from your terminal after approval; applied before merge |
| Private/deleted review comment leakage | High | Visibility rules in one tested pure function used by every route and the page |
| Vote count drift | Med | Transactional update + test that score equals vote sum |
| Spam before anti-spam module | Med | 20/hour cap + `writes` limiter; body length cap; anti-spam module planned |
| Notification spam (vote toggling) | Low | Notify only on first upvote per voter/comment; record-based dedupe test |

## Open questions
None blocking. (Production default for downvotes is decided at launch with `safety`.)
