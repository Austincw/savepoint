import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { commentsEnabled } from "@/lib/feature-flags";
import { canViewReview } from "@/lib/review-access";
import { decodeCursor, parsePageSize } from "@/lib/pagination";
import { getReviewById } from "@/server/queries/reviews";
import { getCommentContext, getTopLevelComments } from "@/server/queries/comments";
import { prisma } from "@/lib/prisma";
import { parseCommentBody, parseSpoilerFlag, resolveParent, toApiComment } from "@/lib/comments";
import { enqueueJob } from "@/server/jobs/queue";
import { getHiddenUserIds, isBlockedEitherWay } from "@/server/queries/safety";
import { guardContent, rememberContent } from "@/server/queries/content-guard";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

// GET /api/reviews/[id]/comments?cursor=<base64>&limit=20
// Top-level comments, newest first, each with a preview of its first replies.
export async function GET(req: NextRequest, context: RouteContext) {
  if (!commentsEnabled()) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { id } = await context.params;
  const [review, viewer] = await Promise.all([getReviewById(id), getSessionUser(req)]);

  // Same answer for missing, deleted, and private-to-others: no hint that it exists
  if (!review || !canViewReview(review, viewer?.id)) {
    return NextResponse.json({ error: "Review not found." }, { status: 404 });
  }

  const { searchParams } = req.nextUrl;
  const cursor = searchParams.get("cursor");
  if (cursor && !decodeCursor(cursor)) {
    return NextResponse.json({ error: "Invalid cursor." }, { status: 400 });
  }

  const result = await getTopLevelComments(id, {
    limit: parsePageSize(searchParams.get("limit"), 20),
    cursor,
    viewerId: viewer?.id ?? null,
    // Blocked (either way) and muted people's comments are left out
    excludeUserIds: await getHiddenUserIds(viewer?.id),
  });

  return NextResponse.json(result);
}

// POST /api/reviews/[id]/comments  { body: string, parentId?: string }
// Creates a top-level comment, or a reply (one level deep).
export async function POST(req: NextRequest, context: RouteContext) {
  if (!commentsEnabled()) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // General write limit, then the stricter hourly cap on new comments
  const limited =
    (await withRateLimit(req, "writes", user.id)) ?? (await withRateLimit(req, "comments", user.id));
  if (limited) return limited;

  const { id: reviewId } = await context.params;
  const review = await getReviewById(reviewId);
  if (!review || !canViewReview(review, user.id)) {
    return NextResponse.json({ error: "Review not found." }, { status: 404 });
  }

  // Blocked either way with the review's author: same answer as a review that is not there
  if (review.userId !== user.id && (await isBlockedEitherWay(user.id, review.userId))) {
    return NextResponse.json({ error: "Review not found." }, { status: 404 });
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const input = (payload && typeof payload === "object" ? payload : {}) as {
    body?: unknown;
    parentId?: unknown;
    hasSpoilers?: unknown;
  };

  const text = parseCommentBody(input.body);
  if (!text.ok) return NextResponse.json({ error: text.error }, { status: 422 });

  const spoiler = parseSpoilerFlag(input.hasSpoilers);
  if (!spoiler.ok) return NextResponse.json({ error: spoiler.error }, { status: 422 });

  if (input.parentId !== undefined && typeof input.parentId !== "string") {
    return NextResponse.json({ error: "parentId must be a string." }, { status: 422 });
  }
  const requestedParentId = input.parentId as string | undefined;

  const parentRow = requestedParentId ? await getCommentContext(requestedParentId) : null;
  const parent = resolveParent(requestedParentId, parentRow, reviewId);
  if (!parent.ok) return NextResponse.json({ error: parent.error }, { status: 404 });
  if (parentRow && parentRow.userId !== user.id && (await isBlockedEitherWay(user.id, parentRow.userId))) {
    return NextResponse.json({ error: "Comment not found." }, { status: 404 });
  }
  // A reply to a reply lands in the top-level comment's thread, so that author counts too
  if (parentRow?.parentId) {
    const top = await getCommentContext(parentRow.parentId);
    if (top && top.userId !== user.id && (await isBlockedEitherWay(user.id, top.userId))) {
      return NextResponse.json({ error: "Comment not found." }, { status: 404 });
    }
  }

  // Anti-spam: link limits, new-account links, repeats. Refused text is never saved or announced.
  const verdict = await guardContent({ userId: user.id, kind: "comment", text: text.body });
  if (!verdict.ok) return NextResponse.json({ error: verdict.message }, { status: 422 });

  const comment = await prisma.comment.create({
    data: {
      userId: user.id,
      reviewId,
      body: text.body,
      hasSpoilers: spoiler.value,
      parentId: parent.parentId,
    },
    include: {
      user: { select: { username: true, displayName: true, name: true, avatarUrl: true, image: true } },
    },
  });

  await rememberContent({ userId: user.id, kind: "comment", text: text.body });

  // Who hears about it: a top-level comment tells the review author; a reply tells the
  // author of the comment replied to (not the review author: that is a conversation
  // between others). Never yourself. Notification failures never fail the request.
  const recipientId = requestedParentId ? parentRow?.userId : review.userId;
  if (recipientId && recipientId !== user.id) {
    const actorName =
      comment.user.displayName ?? comment.user.name ?? comment.user.username ?? "Someone";
    await enqueueJob({
      type: "send-notification",
      payload: {
        recipientId,
        type: requestedParentId ? "COMMENT_REPLIED" : "REVIEW_COMMENTED",
        actorId: user.id,
        actorName,
        actorAvatar: comment.user.avatarUrl ?? comment.user.image ?? undefined,
        message: requestedParentId
          ? "replied to your comment"
          : `commented on your review of ${review.game.title}`,
        linkUrl: `/reviews/${reviewId}#comment-${comment.id}`,
      },
    });
  }

  return NextResponse.json({ data: toApiComment(comment, user.id) }, { status: 201 });
}
