# Spec: mentions — V1

Status: APPROVED 2026-12-14 (owner took the recommended answers; changes since the draft are in "Decisions" below). Module of `spec/capability-map.md`.
Depends on: review-comments, notification-settings (Mentions switch), safety (blocks and mutes).

## Objective
Typing `@username` in a comment or a review turns it into a link to that person's profile and tells them
they were mentioned, so people can bring each other into a conversation.

## Assumptions (correct me)
1. **Where it works:** comment text and review text (new posts, and review edits). Not in list descriptions, bios, log notes or the game page (later if wanted).
2. **What counts as a mention:** `@` followed by a valid username (3 to 20 lowercase letters, digits or underscores), where the `@` comes at the start or after a space or punctuation, so emails like `a@b.com` are not mentions. Typing capitals (`@Bob`) still finds `bob`.
3. **Only real people become mentions.** When you post, the server checks each name. Names that don't exist stay plain text; names that exist become a link and a notification.
4. **Your text is never rewritten.** What you typed is what is stored; links are drawn when the page is shown, only for names that were recognised at posting time.
5. **At most 5 people per comment or review** get recognised (the rest stay plain text). Mentioning the same person twice counts once. Mentioning yourself does nothing.
6. **Notification:** type `MENTIONED` (already exists), respecting the person's Mentions switch (in-app and push) from notification settings. Text: "mentioned you in a comment on {game}" or "mentioned you in a review of {game}"; it links to that comment or review.
7. **No double pings.** If the person is already being notified by the same action (the review's author when someone comments, or the author you are replying to), they get only that one notification, not a second "mention".
8. **Safety rules:** if either of you has blocked the other, the name stays plain text, no mention is saved and nobody is notified (silent, like everywhere else). If the person muted you, they simply don't get the notification.
9. **Private reviews:** mentions in a private review do nothing (only you can see it).
10. **Editing a review** re-checks its text: only people newly mentioned are notified; people no longer mentioned lose the link; nobody is re-notified for an unchanged mention. (Comments can't be edited today.)
11. **Deleting** a comment or review removes its mentions; the links disappear with the text.
12. **Replies:** the "@username" the reply box already pre-fills counts as a mention, so it is a link, but by rule 7 it gives the person one notification (the reply one), not two.

## Decisions (owner, 2026-12-14 and 2026-12-25)
- Type-ahead suggestions: yes, built last so the core can ship without it.
- Cap of 5 people per post, and it is adjustable like the anti-spam numbers (`SPAM_MENTIONS_PER_POST`, default 5).
- Anyone can be mentioned unless they blocked you (or you blocked them); they can mute you or turn the Mentions switch off.
- Usernames cannot be changed today but the owner may allow it later. So each mention stores the person's id AND the handle as typed. Display always links to the person's CURRENT username (and shows it), so old mentions follow a rename and never point at whoever takes the old name.
- Onboarding gets a clear "your username can't be changed for now" line next to the button.

## Data model (new, RLS enabled, deny by default)
- `CommentMention { commentId, mentionedUserId, handle, createdAt }`, `@@id([commentId, mentionedUserId])`, `@@index([mentionedUserId, createdAt])`, cascade from the comment and from the user
- `ReviewMention { reviewId, mentionedUserId, handle, createdAt }`, same shape
- Two tables rather than one polymorphic table so the database itself cleans up when a comment, review or user is deleted

## API
- No new routes. Existing create-comment and save-review routes extract, check and save mentions after the post is saved, and queue the notifications; failures never fail the post.
- `ApiComment` gains `mentions: { handle, username }[]` (what was typed, and the person's current username); review data gains the same, so the page knows which `@names` to link. This is additive; existing clients keep working.
- Pure rules in `lib/mentions.ts` (`extractMentions`, `splitMentions`); one query helper in `server/queries/safety.ts` to find which of a set of people are blocked either way with the poster (a single database call, not one per name).

## UI
- Comment and review text shows recognised `@names` as links (a subtle highlight), plain text otherwise.
- Optional last task in this module: type-ahead when you type `@` in the comment box (people you follow first, then people whose username starts with what you typed). See open question 1.

## Testing Strategy
Tests first for the pure rules (finding mentions, ignoring emails, case, duplicates, the cap of 5, splitting text into text and link pieces).
Service tests for each rule above: unknown names ignored, blocked either way ignored, self ignored, private review ignored, no double notification, edit adds/removes correctly and only notifies new people.
Route tests for create-comment and save-review. Real-database run: post with mentions, edit, delete, block then mention. Browser check that links render, escape correctly and never inject HTML.

## Boundaries
- Always: mentions are plain text plus a link built from a validated username; never render user text as HTML; never reveal whether someone blocked or muted you.
- Ask first: allowing mentions anywhere else; raising the limit of 5; adding email or digest notifications for mentions.
- Never: notify someone about a mention they can't see (private review) or across a block; let a mention bypass a person's notification settings.

## Success Criteria
1. `@alice` in a public comment or review links to Alice's profile and Alice gets one notification (unless she turned Mentions off, muted you, or you're blocked either way).
2. Emails, unknown names, yourself, blocked people and anything past the 5th person stay plain text and notify nobody.
3. Editing a review notifies only newly mentioned people.
4. Replying with the pre-filled `@name` notifies that person once.
5. Deleting the post removes its mentions; deleting an account removes mentions of that person.
6. No change to existing comment or review behaviour for text without mentions.

## Out of Scope (Deferred)
Mentions in lists, bios and log notes; a "mentions of me" inbox page; mentioning groups or "everyone"; email notifications; hashtags; rich text or markdown; editing comments.

## Open Questions
1. Include type-ahead suggestions when typing `@`? (Recommended: yes, as the last task of this module so the core can ship without it if it gets large.)
2. Is 5 people per post the right cap?
3. Should anyone be mentionable, even people who don't follow you? (Recommended: yes, anyone who has not blocked you; they can mute you or turn the switch off.)
