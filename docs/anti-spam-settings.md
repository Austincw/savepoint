# Anti-spam settings

Every anti-spam number lives in one file, `apps/web/src/lib/anti-spam-config.ts`, with its default.
Each can be overridden with an environment variable in Vercel (Settings → Environment Variables).
**A redeploy applies a change.** A missing, blank, non-numeric, negative, decimal or out-of-range value is
ignored and the default is used, so a typo can never switch protection off or lock everyone out.

| Variable | Default | Allowed | What it does |
|---|---|---|---|
| `SPAM_CHECKS_ENABLED` | on | `false` turns off | Master switch for the content check (links and repeats). Off only for exactly `false`; any typo keeps it on. Rate limits are not affected. |
| `SPAM_COMMENT_MAX_LINKS` | 2 | 0 to 50 | Links allowed in one comment or reply |
| `SPAM_REVIEW_MAX_LINKS` | 3 | 0 to 50 | Links allowed in one public review |
| `SPAM_LIST_MAX_LINKS` | 3 | 0 to 50 | Links allowed in a public list's title plus description |
| `SPAM_NEW_ACCOUNT_HOURS` | 24 | 0 to 720 | Accounts younger than this may not post any link. 0 turns the rule off. |
| `SPAM_REPEAT_WINDOW_HOURS` | 24 | 0 to 168 | The same text posted again within this time is refused. 0 turns the rule off. |
| `SPAM_REPEAT_MIN_CHARS` | 20 | 1 to 1000 | Repeats only count for text with at least this many letters and digits, so "thanks" or "lol" can repeat |
| `SPAM_WRITES_PER_MINUTE` | 30 | 1 to 1000 | Actions per person per minute (follow, like, log, review and list changes, comments), website and API share one allowance |
| `SPAM_CREATES_PER_HOUR` | 10 | 1 to 1000 | Reviews and lists a person may create per hour, combined |
| `SPAM_COMMENTS_PER_HOUR` | 20 | 1 to 1000 | Comments and replies a person may post per hour |
| `SPAM_MENTIONS_PER_POST` | 5 | 1 to 20 | People who count as mentioned in one comment or review; further `@names` stay plain text |

## What is checked, and where
- **Text checked:** comments and replies, public reviews, public list titles and descriptions. Private reviews and lists are skipped until they are made public.
- **Refusal messages** name the rule but never the number ("There are too many links in this post", "Links aren't allowed on new accounts yet", "You already posted this recently."). Nothing is saved, nobody is notified.
- **Logs:** refusals are logged as `[content-check] refused rule=<rule> kind=<kind>`; the text is never logged.

## How repeat detection stores things
A hash of the normalised text (lower case, no spacing or punctuation) is reserved in Redis under
`spam:repeat:<userId>:<kind>:<hash>` for the repeat window, in one atomic step. It is released if saving fails.
The text itself is never stored. Keys expire on their own. If Redis is unreachable, the repeat rule is skipped
(links and rate limits on the other paths still apply) and an error is logged.

## Tuning notes
- Link limit too strict for a real conversation: raise `SPAM_COMMENT_MAX_LINKS`.
- A wave of throwaway accounts: raise `SPAM_NEW_ACCOUNT_HOURS` (for example 72).
- Emergency (the check is refusing real people): set `SPAM_CHECKS_ENABLED=false`, redeploy, then investigate.
- To clear a stuck repeat reservation for one person: delete their `spam:repeat:<userId>:*` keys in Upstash.
