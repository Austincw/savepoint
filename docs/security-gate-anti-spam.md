# Security gate: anti-spam foundation (2026-12-25)

Scope: adjustable settings, the shared content check (links, new-account links, repeats), rate limits on the
website's own actions and on review/list creation, spoiler tags on comments.
Method: threat model (a spammer posts links or floods, repeats text, evades the counters, races two requests, or
tampers with limits; a normal person must not be locked out), abuse cases written as tests, code walk, real
database and real Redis runs on dev, real browser click-through on dev, and automated review of every commit
(all findings fixed, see below).

## Result: PASS to merge. One additive database migration (spoiler tag); no new dependencies.

| Area | Finding |
|---|---|
| Authentication / authorization | Every guarded path runs after the sign-in check. Repeat keys are per person, so one person's text can never block another's. |
| Rate limiting | The website's server actions (follow, likes, logging, review and list create/edit/delete, list entries) had no limit before; they now share the API's per-person allowance. Creating reviews and lists has an extra hourly cap on the website and the API. |
| Input validation | Spoiler flag accepts only real booleans (422 otherwise). Settings overrides accept only whole numbers inside a range; anything else falls back to the default. |
| Spam evasion | Links are counted per `http(s)://`, so comma-joined, glued-together and `https://,@host` forms are counted. Repeats ignore case, spacing and punctuation. Delete-and-repost, edits into spam, and deleted lists still count as repeats. |
| Races | The repeat reservation is atomic (`SET NX EX`): of several identical simultaneous posts exactly one passes (tested against real Redis). The reservation is released if saving fails. List edits write only if the list is unchanged since it was checked (409 otherwise). |
| Privacy | Redis holds only a hash of normalised text under an expiring key; text is never stored or logged. Private reviews and lists are not checked. A private item made public is checked in full. |
| Error messages | Name the rule, never the numbers, so thresholds are harder to game. |
| Configuration safety | A typo cannot disable protection (master switch is off only for exactly `false`); rate limits cannot be set to zero. |
| Injection / XSS | No new raw SQL; comment text is still rendered as plain text. The spoiler button replaces text with fixed wording. |
| Dependencies / secrets | No dependency changes; nothing secret in the diff. |

## Fixed during the gate (found by automated review of each commit)
- Comma-joined and glued links counted as one link; `https://,@host` was not counted at all.
- Repeat history missed deleted lists, edits and busy accounts (replaced by the Redis reservation).
- Private to public skipped the repeat check; simultaneous identical posts; simultaneous list edits.
- Found while testing: editing only a list's title on the website silently made a private list public (default values were applied to an edit). Fixed, with a test. This predates the anti-spam work.

## Known limits (accepted for now)
- Spam is slowed, not stopped: link disguises (`example[.]com`, look-alike characters) are not caught, and tiny text changes ("great game 1", "great game 2") are not repeats. Reports, blocking and the settings above are the backstop.
- If Redis is down the repeat rule is skipped (fail open, logged); rate limits fail open as before.
- "New account" is only age; there is no email confirmation yet (needs a domain), so throwaway accounts can be created in bulk.
- Rate limits are per signed-in person, not per network address.
- Only comments, reviews and lists are checked, not bios, display names, log notes or usernames.
- A spoiler comment's text is still sent to the browser and hidden on screen (the same as reviews): protection against accidents, not determined readers.
- The mobile app has no spoiler checkbox yet; the API accepts the tag.
- No language filter, no automatic action on reports, no moderation screen (all later modules).
