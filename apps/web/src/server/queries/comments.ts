import { prisma } from "@/lib/prisma";
import { buildPaginatedResult, decodeCursor } from "@/lib/pagination";
import { toApiComment, visibleTopLevel, type ApiComment } from "@/lib/comments";

// Reads for review comments. Every caller must already have checked
// canViewReview(): nothing here looks at review privacy.

const AUTHOR_SELECT = {
  username: true,
  displayName: true,
  name: true,
  avatarUrl: true,
  image: true,
} as const;

const PREVIEW_REPLIES = 3;

// Recognised @names ride along with every comment read (no extra round trips)
const MENTIONS = {
  mentions: { select: { handle: true, mentionedUser: { select: { username: true } } } },
} as const;

interface ReadOptions {
  limit: number;
  cursor?: string | null;
  viewerId?: string | null;
  // Authors to hide (the `safety` module passes blocked users here). Empty for now.
  excludeUserIds?: string[];
}

export interface CommentPage {
  data: ApiComment[];
  nextCursor: string | null;
}

function authorFilter(excludeUserIds: string[] = []) {
  return excludeUserIds.length > 0 ? { userId: { notIn: excludeUserIds } } : {};
}

function viewerVote(viewerId?: string | null) {
  return viewerId ? { votes: { where: { userId: viewerId }, select: { value: true } } } : {};
}

// Top-level comments, newest first, each with a short preview of live replies.
export async function getTopLevelComments(
  reviewId: string,
  opts: ReadOptions
): Promise<CommentPage> {
  const { limit, viewerId, excludeUserIds } = opts;
  const cursor = decodeCursor(opts.cursor);
  const exclude = authorFilter(excludeUserIds);

  const rows = await prisma.comment.findMany({
    where: {
      reviewId,
      parentId: null,
      ...exclude,
      ...(cursor ? { createdAt: { lt: cursor } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit + 1, // one extra row tells us whether another page exists
    include: {
      user: { select: AUTHOR_SELECT },
      ...MENTIONS,
      ...viewerVote(viewerId),
      _count: { select: { replies: { where: { deletedAt: null, ...exclude } } } },
      replies: {
        where: { deletedAt: null, ...exclude },
        orderBy: { createdAt: "asc" },
        take: PREVIEW_REPLIES,
        include: { user: { select: AUTHOR_SELECT }, ...MENTIONS, ...viewerVote(viewerId) },
      },
    },
  });

  // Paginate first, then hide deleted-without-replies, so cursors stay stable
  const page = buildPaginatedResult(rows, limit);
  const visible = visibleTopLevel(
    page.items.map((c) => ({ ...c, replyCount: c._count.replies }))
  );

  return { data: visible.map((c) => toApiComment(c, viewerId)), nextCursor: page.nextCursor };
}

// Live replies to one top-level comment, oldest first.
export async function getReplies(parentId: string, opts: ReadOptions): Promise<CommentPage> {
  const { limit, viewerId, excludeUserIds } = opts;
  const cursor = decodeCursor(opts.cursor);

  const rows = await prisma.comment.findMany({
    where: {
      parentId,
      deletedAt: null,
      ...authorFilter(excludeUserIds),
      ...(cursor ? { createdAt: { gt: cursor } } : {}),
    },
    orderBy: { createdAt: "asc" },
    take: limit + 1,
    include: { user: { select: AUTHOR_SELECT }, ...MENTIONS, ...viewerVote(viewerId) },
  });

  const page = buildPaginatedResult(rows, limit);
  return { data: page.items.map((c) => toApiComment(c, viewerId)), nextCursor: page.nextCursor };
}

// Just what the routes need to authorize a request about one comment.
export async function getCommentContext(id: string) {
  return prisma.comment.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      reviewId: true,
      parentId: true,
      deletedAt: true,
      review: { select: { userId: true, isPrivate: true, deletedAt: true } },
    },
  });
}
