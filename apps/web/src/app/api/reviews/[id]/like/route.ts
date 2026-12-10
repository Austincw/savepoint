import { type NextRequest, NextResponse } from "next/server";
import { isBlockedEitherWay } from "@/server/queries/safety";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";
import { enqueueJob } from "@/server/jobs/queue";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

// POST /api/reviews/[id]/like — toggle like on a review
export async function POST(req: NextRequest, context: RouteContext) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "writes", user.id);
  if (limited) return limited;

  const { id: reviewId } = await context.params;

  const review = await prisma.review.findUnique({
    where: { id: reviewId },
    select: { id: true, userId: true, isPrivate: true, deletedAt: true, user: { select: { username: true, displayName: true, name: true, avatarUrl: true, image: true } } },
  });
  if (!review) return NextResponse.json({ error: "Review not found." }, { status: 404 });

  const existing = await prisma.reviewLike.findUnique({
    where: { userId_reviewId: { userId: user.id, reviewId } },
  });

  if (existing) {
    await prisma.reviewLike.delete({ where: { userId_reviewId: { userId: user.id, reviewId } } });
    return NextResponse.json({ liked: false });
  }

  // New likes are only allowed on reviews the viewer can actually see. Removing an
  // existing like (above) stays allowed even if the review has since gone private.
  if (review.deletedAt || (review.isPrivate && review.userId !== user.id)) {
    return NextResponse.json({ error: "Review not found." }, { status: 404 });
  }

  if (review.userId !== user.id && (await isBlockedEitherWay(user.id, review.userId))) {
    return NextResponse.json({ error: "Review not found." }, { status: 404 });
  }

  await prisma.reviewLike.create({ data: { userId: user.id, reviewId } });

  // Notify review author (non-blocking)
  if (review.userId !== user.id) {
    const liker = await prisma.user.findUnique({
      where: { id: user.id },
      select: { username: true, displayName: true, name: true, avatarUrl: true, image: true },
    });
    await enqueueJob({
      type: "send-notification",
      payload: {
        recipientId: review.userId,
        type: "REVIEW_LIKED",
        actorId: user.id,
        actorName: liker?.displayName ?? liker?.name ?? liker?.username ?? "Someone",
        actorAvatar: liker?.avatarUrl ?? liker?.image ?? undefined,
        message: "liked your review",
        linkUrl: `/reviews/${reviewId}`,
      },
    });
  }

  return NextResponse.json({ liked: true });
}
