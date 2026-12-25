// Pure rules for review comments. No database, no framework: every route and the UI
// go through these so the rules are tested in one place.

export const COMMENT_MAX_LENGTH = 1000;
// A comment at or below this score is collapsed behind a "show" click (never hidden for good)
export const COLLAPSE_SCORE = -5;

// ---- Body ----

export type ParseResult = { ok: true; body: string } | { ok: false; error: string };

export function parseCommentBody(input: unknown): ParseResult {
  if (typeof input !== "string") return { ok: false, error: "Comment text is required." };
  const body = input.trim();
  if (body.length === 0) return { ok: false, error: "Comment text is required." };
  if (body.length > COMMENT_MAX_LENGTH) {
    return { ok: false, error: `Comments can be at most ${COMMENT_MAX_LENGTH} characters.` };
  }
  return { ok: true, body };
}

// ---- Spoiler tag ----

export type SpoilerResult = { ok: true; value: boolean } | { ok: false; error: string };

// Optional on create; left out means "not a spoiler". Only a real boolean is accepted.
export function parseSpoilerFlag(input: unknown): SpoilerResult {
  if (input === undefined) return { ok: true, value: false };
  if (typeof input !== "boolean") return { ok: false, error: "hasSpoilers must be true or false." };
  return { ok: true, value: input };
}

// ---- Replies (one level only) ----

export interface ParentRow {
  id: string;
  reviewId: string;
  parentId: string | null;
  deletedAt: Date | null;
}

export type ParentResult = { ok: true; parentId: string | null } | { ok: false; error: string };

// `parent` is the row for `requestedParentId` (or null if it was not found).
// A reply to a reply is attached to the top-level comment, so threads stay one level deep.
export function resolveParent(
  requestedParentId: string | undefined,
  parent: ParentRow | null,
  reviewId: string
): ParentResult {
  if (!requestedParentId) return { ok: true, parentId: null };
  if (!parent || parent.reviewId !== reviewId || parent.deletedAt) {
    return { ok: false, error: "Comment not found." };
  }
  return { ok: true, parentId: parent.parentId ?? parent.id };
}

// ---- Presentation ----

export interface CommentRow {
  id: string;
  body: string;
  hasSpoilers?: boolean;
  deletedAt: Date | null;
  score: number;
  createdAt: Date;
  userId: string;
}

export function presentComment<T extends CommentRow>(row: T) {
  const isDeleted = row.deletedAt !== null;
  return {
    ...row,
    body: isDeleted ? null : row.body,
    isDeleted,
    collapsed: !isDeleted && row.score <= COLLAPSE_SCORE,
  };
}

// A deleted top-level comment stays as "[deleted]" only while replies hang off it.
export function visibleTopLevel<T extends { deletedAt: Date | null; replyCount: number }>(
  comments: T[]
): T[] {
  return comments.filter((c) => c.deletedAt === null || c.replyCount > 0);
}

// ---- Votes ----

export type VoteValue = -1 | 0 | 1;

export type VoteResult =
  | { ok: true; next: VoteValue; delta: number }
  | { ok: false; status: 403 | 422; error: string };

function isVoteValue(v: unknown): v is VoteValue {
  return v === -1 || v === 0 || v === 1;
}

export function applyVote(
  current: VoteValue,
  requested: unknown,
  ctx: { isOwnComment: boolean; downvotesEnabled: boolean }
): VoteResult {
  if (!isVoteValue(requested)) {
    return { ok: false, status: 422, error: "Vote must be -1, 0, or 1." };
  }
  if (ctx.isOwnComment) {
    return { ok: false, status: 403, error: "You can't vote on your own comment." };
  }
  if (requested === -1 && !ctx.downvotesEnabled) {
    return { ok: false, status: 403, error: "Downvotes are not enabled." };
  }
  return { ok: true, next: requested, delta: requested - current };
}

// The "someone upvoted your comment" notification fires once per voter and comment,
// the first time they upvote it, however often they toggle afterwards.
export function shouldNotifyUpvote(next: VoteValue, notifiedAt: Date | null): boolean {
  return next === 1 && notifiedAt === null;
}

// ---- API shape ----

export interface CommentAuthorRow {
  username: string | null;
  displayName: string | null;
  name: string | null;
  avatarUrl: string | null;
  image: string | null;
}

export interface CommentWithRelations extends CommentRow {
  user: CommentAuthorRow;
  votes?: { value: number }[]; // the viewer's own vote only (empty/absent when signed out)
  _count?: { replies: number }; // live (non-deleted) replies
  replies?: CommentWithRelations[];
  // Who was mentioned: the handle as typed, and that person's username now
  mentions?: { handle: string; mentionedUser: { username: string | null } }[];
}

export interface ApiComment {
  id: string;
  body: string | null;
  isDeleted: boolean;
  collapsed: boolean;
  createdAt: string;
  score: number;
  myVote: VoteValue;
  isMine: boolean; // true only for the signed-in viewer's own live comments
  replyCount: number;
  hasSpoilers: boolean; // shown behind a click-to-reveal; always false for deleted comments
  // Recognised @names in the body: what was typed and the person's CURRENT username
  mentions: { handle: string; username: string }[];
  author: { username: string | null; displayName: string | null; avatarUrl: string | null } | null;
  replies?: ApiComment[];
}

// The only place a database comment becomes an API response. Whitelists fields, so
// internals (userId, deletedAt, vote rows of other users) can never leak by accident.
export function toApiComment(row: CommentWithRelations, viewerId?: string | null): ApiComment {
  const shown = presentComment(row);
  const vote = row.votes?.[0]?.value;

  return {
    id: row.id,
    body: shown.body,
    isDeleted: shown.isDeleted,
    collapsed: shown.collapsed,
    createdAt: row.createdAt.toISOString(),
    score: row.score,
    myVote: vote === 1 || vote === -1 ? vote : 0,
    isMine: !shown.isDeleted && !!viewerId && row.userId === viewerId,
    replyCount: row._count?.replies ?? 0,
    hasSpoilers: !shown.isDeleted && row.hasSpoilers === true,
    mentions: shown.isDeleted
      ? []
      : (row.mentions ?? []).flatMap((m) =>
          m.mentionedUser.username ? [{ handle: m.handle, username: m.mentionedUser.username }] : []
        ),
    // A deleted comment shows no author, so "[deleted]" really is anonymous
    author: shown.isDeleted
      ? null
      : {
          username: row.user.username,
          displayName: row.user.displayName ?? row.user.name,
          avatarUrl: row.user.avatarUrl ?? row.user.image,
        },
    ...(row.replies ? { replies: row.replies.map((r) => toApiComment(r, viewerId)) } : {}),
  };
}
