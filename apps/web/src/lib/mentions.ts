// Pure rules for @mentions: finding them in text and splitting text for display.
// No database, no framework. A mention is an "@" at the start of the text or after a
// space or punctuation, followed by a whole username (3 to 20 letters, digits or
// underscores). Emails, URLs like medium.com/@name, and names inside other words are
// not mentions. Capitals are accepted; matching is by lower case.

// The "@" may not follow a letter, digit, underscore, another "@" or "/", and the name
// may not run on into more letters (so "@alicé" or a 21-letter name is not cut short).
const MENTION_RE = /(?<![\p{L}\p{N}_@/])@([A-Za-z0-9_]{3,20})(?![\p{L}\p{N}_])/gu;

/** Most distinct candidates looked at per text, so a pasted wall of names stays cheap. */
export const MAX_MENTION_CANDIDATES = 20;

/** Distinct lower-case handles in order of first appearance. */
export function extractHandles(text: string, max: number = MAX_MENTION_CANDIDATES): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(MENTION_RE)) {
    const handle = match[1].toLowerCase();
    if (!found.includes(handle)) found.push(handle);
    if (found.length >= max) break;
  }
  return found;
}

export interface RecognisedMention {
  /** What was typed when the post was saved (lower case). */
  handle: string;
  /** The person's username NOW, so links follow a rename. */
  username: string;
}

/** What the database returns for a post's mentions (see MENTIONS_SELECT). */
export interface MentionRow {
  handle: string;
  mentionedUser: { username: string | null };
}

/** Add to a comment or review query to load its mentions in the same round trip. */
export const MENTIONS_SELECT = {
  mentions: { select: { handle: true, mentionedUser: { select: { username: true } } } },
} as const;

/** Database rows to the shape the UI and API use. People without a username are left out. */
export function toMentionList(rows?: readonly MentionRow[]): RecognisedMention[] {
  return (rows ?? []).flatMap((m) =>
    m.mentionedUser.username ? [{ handle: m.handle, username: m.mentionedUser.username }] : []
  );
}

export type TextPiece = { type: "text"; text: string } | { type: "mention"; text: string; username: string };

/**
 * Splits text into plain pieces and recognised mentions. Only names that were recognised
 * when the post was saved become links; every other "@name" stays text. Joining the
 * pieces gives back the original text (a mention shows the current username).
 */
export function splitMentions(text: string, mentions: readonly RecognisedMention[]): TextPiece[] {
  if (mentions.length === 0) return [{ type: "text", text }];
  const byHandle = new Map(mentions.map((m) => [m.handle.toLowerCase(), m.username]));

  const pieces: TextPiece[] = [];
  let last = 0;
  for (const match of text.matchAll(MENTION_RE)) {
    const username = byHandle.get(match[1].toLowerCase());
    if (!username) continue;
    const start = match.index ?? 0;
    if (start > last) pieces.push({ type: "text", text: text.slice(last, start) });
    pieces.push({ type: "mention", text: `@${username}`, username });
    last = start + match[0].length;
  }
  if (last < text.length || pieces.length === 0) pieces.push({ type: "text", text: text.slice(last) });
  return pieces;
}

/** The "@name" being typed: where its "@" is, where the name ends, and what is typed up to the cursor. */
export interface MentionDraft {
  start: number;
  end: number;
  /** Lower case, 1 to 20 characters. */
  query: string;
}

/** The mention the cursor is in, or null. Follows the same rules as finding mentions in saved text. */
export function mentionAtCursor(text: string, cursor: number): MentionDraft | null {
  // 22 characters are enough: the one before the "@", the "@" and a 20-letter name (a surrogate pair adds one)
  const before = text.slice(Math.max(0, cursor - 23), cursor);
  const typed = /(?<![\p{L}\p{N}_@/])@([A-Za-z0-9_]{1,20})$/u.exec(before);
  if (!typed) return null;
  // Picking a name replaces the rest of the word too, when the cursor is in the middle of one
  const rest = /^[A-Za-z0-9_]*/.exec(text.slice(cursor))?.[0].length ?? 0;
  return { start: cursor - typed[0].length, end: cursor + rest, query: typed[1].toLowerCase() };
}

/** Puts the chosen username in place of the draft, followed by a space, and says where the cursor goes. */
export function insertMention(
  text: string,
  draft: Pick<MentionDraft, "start" | "end">,
  username: string
): { text: string; cursor: number } {
  const after = text.slice(draft.end);
  const inserted = `@${username}`;
  return {
    text: text.slice(0, draft.start) + inserted + (after.startsWith(" ") ? "" : " ") + after,
    cursor: draft.start + inserted.length + 1,
  };
}
