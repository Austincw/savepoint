import { prisma } from "@/lib/prisma";
import { canViewReview } from "@/lib/review-access";
import type { ReportTarget } from "@/lib/safety";

export type ReportTargetResult =
  | { ok: true; targetUserId: string; snapshot: Record<string, unknown> }
  | { ok: false; status: 404 | 422; error: string };

const notFound = (what: string): ReportTargetResult => ({ ok: false, status: 404, error: `${what} not found.` });
const own: ReportTargetResult = { ok: false, status: 422, error: "You can't report your own content." };

// Checks the reporter may see what they are reporting, and captures what it says right now
// (so the report still makes sense if the author edits or deletes it afterwards).
export async function resolveReportTarget(
  type: ReportTarget,
  id: string,
  viewerId: string
): Promise<ReportTargetResult> {
  if (type === "COMMENT") {
    const comment = await prisma.comment.findUnique({
      where: { id },
      select: {
        id: true,
        body: true,
        userId: true,
        reviewId: true,
        deletedAt: true,
        review: { select: { userId: true, isPrivate: true, deletedAt: true } },
      },
    });
    if (!comment || comment.deletedAt || !canViewReview(comment.review, viewerId)) return notFound("Comment");
    if (comment.userId === viewerId) return own;
    return {
      ok: true,
      targetUserId: comment.userId,
      snapshot: { body: comment.body, reviewId: comment.reviewId },
    };
  }

  if (type === "REVIEW") {
    const review = await prisma.review.findUnique({
      where: { id },
      select: {
        userId: true,
        body: true,
        rating: true,
        isPrivate: true,
        deletedAt: true,
        game: { select: { title: true } },
      },
    });
    if (!review || !canViewReview(review, viewerId)) return notFound("Review");
    if (review.userId === viewerId) return own;
    return {
      ok: true,
      targetUserId: review.userId,
      snapshot: { body: review.body, rating: review.rating, game: review.game.title },
    };
  }

  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, username: true, displayName: true },
  });
  if (!user) return notFound("User");
  if (user.id === viewerId) return own;
  return {
    ok: true,
    targetUserId: user.id,
    snapshot: { username: user.username, displayName: user.displayName },
  };
}
