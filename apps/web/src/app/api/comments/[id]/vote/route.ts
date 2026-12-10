import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { commentDownvotesEnabled, commentsEnabled } from "@/lib/feature-flags";
import { canViewReview } from "@/lib/review-access";
import { applyVote, shouldNotifyUpvote, type VoteValue } from "@/lib/comments";
import { prisma } from "@/lib/prisma";
import { getCommentContext } from "@/server/queries/comments";
import { enqueueJob } from "@/server/jobs/queue";
import { isBlockedEitherWay } from "@/server/queries/safety";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

// PUT /api/comments/[id]/vote  { value: -1 | 0 | 1 }
// Sets the signed-in user's vote (0 removes it) and returns the new score.
export async function PUT(req: NextRequest, context: RouteContext) {
  if (!commentsEnabled()) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "writes", user.id);
  if (limited) return limited;

  const { id } = await context.params;
  const comment = await getCommentContext(id);
  if (!comment || comment.deletedAt || !canViewReview(comment.review, user.id)) {
    return NextResponse.json({ error: "Comment not found." }, { status: 404 });
  }

  if (comment.userId !== user.id && (await isBlockedEitherWay(user.id, comment.userId))) {
    return NextResponse.json({ error: "Comment not found." }, { status: 404 });
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const requested = (payload as { value?: unknown } | null)?.value;

  const outcome = await prisma.$transaction(async (tx) => {
    // Votes on one comment run one at a time, so two quick clicks (or two voters at
    // once) can't both compute their change from the same old state and drift the score.
    await tx.$queryRaw`SELECT id FROM "Comment" WHERE id = ${id} FOR UPDATE`;

    const existing = await tx.commentVote.findUnique({
      where: { userId_commentId: { userId: user.id, commentId: id } },
      select: { value: true, notifiedAt: true },
    });

    const result = applyVote((existing?.value ?? 0) as VoteValue, requested, {
      isOwnComment: comment.userId === user.id,
      downvotesEnabled: commentDownvotesEnabled(),
    });
    if (!result.ok) return result;

    const notify = shouldNotifyUpvote(result.next, existing?.notifiedAt ?? null);

    await tx.commentVote.upsert({
      where: { userId_commentId: { userId: user.id, commentId: id } },
      create: {
        userId: user.id,
        commentId: id,
        value: result.next,
        ...(notify ? { notifiedAt: new Date() } : {}),
      },
      update: { value: result.next, ...(notify ? { notifiedAt: new Date() } : {}) },
    });

    const { score } =
      result.delta === 0
        ? (await tx.comment.findUnique({ where: { id }, select: { score: true } })) ?? { score: 0 }
        : await tx.comment.update({
            where: { id },
            data: { score: { increment: result.delta } },
            select: { score: true },
          });

    return { ...result, score, notify };
  });

  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }

  // Only the first upvote ever notifies; failures never fail the vote
  if (outcome.notify) {
    const voter = await prisma.user.findUnique({
      where: { id: user.id },
      select: { username: true, displayName: true, name: true, avatarUrl: true, image: true },
    });
    await enqueueJob({
      type: "send-notification",
      payload: {
        recipientId: comment.userId,
        type: "COMMENT_LIKED",
        actorId: user.id,
        actorName: voter?.displayName ?? voter?.name ?? voter?.username ?? "Someone",
        actorAvatar: voter?.avatarUrl ?? voter?.image ?? undefined,
        message: "upvoted your comment",
        linkUrl: `/reviews/${comment.reviewId}#comment-${id}`,
      },
    });
  }

  return NextResponse.json({ score: outcome.score, myVote: outcome.next });
}
