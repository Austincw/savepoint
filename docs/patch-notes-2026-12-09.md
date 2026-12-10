# Savepoint patch notes: 9 December 2026

Everything merged to production today: PRs #16 to #20 (about 40 commits).
Comments are switched on in production; downvotes stay off.

## New features

**Comments on reviews**
- Every public review has its own page with a comment section.
- One level of replies. Replying to a reply starts with `@username` so the conversation stays readable.
- Up-votes on comments (down-votes are built but switched off in production). Comments with a score of -5 or lower are collapsed.
- Delete your own comments. A deleted comment that has replies shows "[deleted]" and keeps its thread.
- 1,000-character limit and a cap of 20 comments per person per hour.
- Review cards now link to their comments from the game page, profiles and reviews list.

**Notifications**
- New notification types: someone commented on your review, someone replied to your comment, someone upvoted your comment (first upvote only).
- New **Settings → Notifications** page: switch in-app and push notifications on or off for New followers, Likes, Comments and replies, and Mentions. Everything is on by default.

**Safety: block, mute and report**
- **Block** someone: silent and two-way. You stop seeing each other's comments, neither of you can comment, reply, vote, like or follow the other, existing follows end, and no notifications pass between you. They are never told.
- **Mute** someone: you stop seeing their comments and getting their notifications. They notice nothing.
- **Report** a comment, review or user, with a reason and optional note. Reporters are never identified to the person reported.
- New "…" menu on other people's comments and profiles, a "Report review" link, and **Settings → Blocked & muted** to undo.

## Improvements

- **One rating per game.** Your star rating now lives only in your game log; your review shows it automatically. The review editor no longer asks for a second rating.
- After posting a review you land back on that game's page.
- Writing a review again after deleting one now works (the new review used to stay hidden).
- Editing a review no longer re-announces it in followers' feeds.
- The review page has an "Edit or delete your review" link for its author.
- Reply notifications have their own icon.

## Security and privacy

- Full security audit completed with fixes: stricter security headers and an enforced content-security policy, session details re-checked against the database, website links restricted to http(s), safer login timing, unexposed internal sync functions, and a safer username-setting route.
- Dependencies upgraded to patched versions (Next.js 16.5.1, Auth.js beta 32, and others).
- Achievements on public profiles now respect each platform's visibility setting and private logs.
- Likes are blocked on private or deleted reviews, on both the website and the API.
- **Feeds no longer show other people's private or deleted reviews, private game logs or private lists**, and cached feeds are cleared the moment something is made private or deleted. This was a gap that existed before today.
- New database tables are locked down by default (row-level security).
- The report-reading script escapes hostile text so a malicious report note can't affect your terminal.

## Bug fixes

- Signing out on the development site no longer sends you to the production site.
- The logged-out navigation bar no longer overflows narrow phone screens.
- Profile tab row (Logs, Reviews, and so on) no longer makes the page scroll sideways on phones.
- Fixed notifications for review likes using the wrong type.
- The mobile app's log and list routes now keep ratings and feeds consistent with the website.
- Updated code to satisfy new lint rules from the latest Next.js tooling.

## Owner tools

- `pnpm reports:list` and `pnpm reports:handle <id>` to read and close user reports (see `docs/safety-reports.md`; production steps included).
- Comments are controlled by the `COMMENTS_ENABLED` setting in Vercel (and `COMMENT_DOWNVOTES_ENABLED` for down-votes, currently unset).
- A `CLAUDE.md` file now records the project's working rules.

## Under the hood

- Three database migrations applied to development and production: comment threads and votes, notification preferences, and block/mute/report tables.
- 404 automated tests (new tests for every rule above), plus real-database and real-browser checks for each feature.
- Written specs, plans, task lists and security-gate reports for each module in `spec/`, `tasks/` and `docs/`.

## Known limits

- No moderation screen yet; reports are read from the command line.
- Down-votes exist but stay off in production.
- Comments can't be edited, only deleted.
- The mobile app has no screens for comments, block, mute or report yet (the APIs are ready).
- Notifications you already had from someone you later block stay in your list.

## Coming next

- `@mentions` (spec drafted, on hold), then friends activity and discovering people.
- Later: spoiler auto-flagging after enough spoiler reports, anti-spam and language filters, clubs, a moderation tool.
