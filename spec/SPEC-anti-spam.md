# Spec: anti-spam foundation — V1

Status: DRAFT (awaiting owner review). Comes before mentions so every later feature inherits it.
Depends on: review-comments, safety.

## Objective
Make spam and flooding hard before more social features arrive: close the rate-limit gap on the website's own actions, put all posted text through one shared check, and let people tag comments as spoilers.

## Assumptions (correct me)
### 1. Rate limits on website actions (closes a real gap)
- The website's actions for posting/deleting reviews, following, liking reviews and lists, creating/editing lists, adding games to lists, and logging games have no rate limit today; the API versions do.
- All of them get the existing "writes" limit (30 per minute per user). Over the limit, the person sees "You're doing that too fast, try again in a moment" and nothing is saved.
- Creating things gets a second, slower cap per user: reviews and lists, 10 per hour combined. Comments keep their 20 per hour.
- If the limiter service is unreachable, these fail open (as today) so an outage doesn't stop people posting.

### 2. One shared content check
- One pure function (`lib/content-check.ts`) judges a piece of text before it is saved, called from every place text is posted: comments, replies, reviews (create and edit), by both the website and the API. Mentions will call it too.
- Rules in V1:
  - **Links:** comments and replies allow up to 2 links, reviews up to 3. Anything starting `http://`, `https://`, `www.` or looking like `name.com/...` counts.
  - **New accounts:** accounts under 24 hours old may not post links at all.
  - **Repeats:** the same text (ignoring case, spacing and punctuation) posted again by the same person within 24 hours is refused, in comments and reviews.
  - **Shouting and stretching:** none in V1 (too many false alarms: "GOTY!!!" is normal in game talk).
- A refused post shows a plain reason ("Links aren't allowed in new accounts yet", "You already posted this"), is never saved, and never notifies anyone. No silent hiding or shadow-banning in V1.
- Nothing is rewritten or censored. Reviews' existing text is not re-checked.
- Each refusal is counted in the server log (rule name only, never the text) so you can see what is being caught.

### 3. Spoiler tags on comments
- Reviews already have a "contains spoilers" option; comments do not. Add the same: a checkbox "Contains spoilers" on the comment and reply boxes.
- A spoiler comment shows "Spoiler: click to reveal" instead of its text, the same way reviews do. Replies work the same.
- The author can't change the tag after posting (comments can't be edited). Others can report it with the existing "Spoiler" reason.
- Data: one new yes/no column on comments (default no), so existing comments are untouched.

## Not in V1 (decided: later)
Language/profanity filter (needs per-user setting and careful word lists; the content check is where it will plug in), automatic spoiler flagging from reports, captchas, email confirmation (needs your domain), automatic detection of spam accounts, a moderation screen.

## Testing Strategy
Tests first for the pure content check (every rule, boundary counts, new-account cutoff, duplicates ignoring case/spacing, false-alarm cases like "GOTY!!!" and "pc.gg" style names). Action tests for rate limiting (limit hit → error, nothing saved). Route tests for comments/replies/reviews (refusal reason, nothing saved, no notification). Spoiler: route test, UI check in a real browser. Real-database run for duplicate detection and new-account rule.

## Boundaries
- Always: refuse before saving; generic messages that don't teach evasion beyond the rule shown; log rule names only.
- Ask first: raising or lowering the numbers above; applying the check to lists, bios or log notes.
- Never: delete or rewrite anyone's existing content; reveal other people's rate-limit status; block based on guessing someone's intent.

## Success Criteria
1. 31 quick likes, follows or list edits from the website in a minute: the 31st is refused. Same for creating more than 10 reviews/lists in an hour.
2. A comment or review with too many links, a link from a day-old account, or a repeat of your own text from the last 24 hours is refused with a clear reason and not saved.
3. Normal posts (including "GOTY!!!", game titles, one link) go through unchanged.
4. A comment tagged as spoiler is hidden behind a reveal for everyone, including in the author's own view.
5. One database migration (additive, applied to dev and prod before merge); everything else is code.

## Open Questions
1. Are the numbers right: 2 links for comments, 3 for reviews, 24 hours for "new account", 10 creations an hour?
2. Should list titles/descriptions get the content check too? (Recommended: yes, same rules, since they are public text.)
