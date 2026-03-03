import { type NextRequest, NextResponse } from "next/server";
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
    select: { id: true, userId: true, user: { select: { username: true, displayName: true, name: true, avatarUrl: true, image: true } } },
  });
  if (!review) return NextResponse.json({ error: "Review not found." }, { status: 404 });

  const existing = await prisma.reviewLike.findUnique({
    where: { userId_reviewId: { userId: user.id, reviewId } },
  });

  if (existing) {
    await prisma.reviewLike.delete({ where: { userId_reviewId: { userId: user.id, reviewId } } });
    return NextResponse.json({ liked: false });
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
        type: "REVIEW_LIKE",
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
