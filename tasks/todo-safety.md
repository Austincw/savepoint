# Tasks: safety (spec/SPEC-safety.md)

## Phase 1: Data and rules
- [x] **S1 (S)** Schema `UserBlock`, `UserMute`, `Report` (+ enums) + migration (RLS), apply to DEV only
- [x] **S2 (S)** Pure rules `lib/safety.ts` (report input validation, block/mute caps, self checks) with tests
- [x] **S3 (M)** Queries `server/queries/safety.ts`: hidden user ids, blocked-either-way, lists, with tests

## Phase 2: APIs and enforcement
- [x] **S4 (M)** Block/mute endpoints (idempotent; block removes follows both ways) + `GET /api/users/me/blocks`
- [x] **S5 (L)** Enforce: comment reads, create/reply/vote, notifications, follow, likes, feed (a test per rule)
- [ ] **S6 (M)** `POST /api/reports` (snapshot of the content, one per reporter+item) + list/handle scripts
- [ ] **Checkpoint B**: full API tested incl. real-database flow; review with owner

## Phase 3: UI
- [ ] **S7 (M)** Comment menu (report/block/mute), profile menu, review report, report dialog
- [ ] **S8 (S)** Settings "Blocked and muted" list with undo
- [ ] **Checkpoint C**: dev click-through

## Phase 4: Gate
- [ ] **S9 (M)** Security gate, PR (prod migration run by owner), then comments can be enabled in prod
