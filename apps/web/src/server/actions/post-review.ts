"use server";

import { isBlockedEitherWay } from "@/server/queries/safety";
import { canViewReview } from "@/lib/review-access";
import { auth } from "@/lib/auth";
import { saveReview } from "@/server/reviews/save-review";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { recordActivity, invalidateAuthorFeeds } from "@/server/queries/feed";
import { enqueueJob } from "@/server/jobs/queue";
import { invalidateUser, invalidateGame } from "@/lib/cache";
import type { ActionResult } from "./log-game";
import { guardAction } from "@/lib/action-guard";
import { guardReview, withRelease } from "@/server/queries/content-guard";
import { syncReviewMentions } from "@/server/mentions/review-mentions";

const reviewSchema = z.object({
  gameId: z.string().cuid(),
  gameSlug: z.string().min(1).max(150).trim(),
  body: z.string().min(1).max(10000).trim(),
  hasSpoilers: z.boolean().default(false),
  isPrivate: z.boolean().default(false),
});

export type CreateReviewInput = z.infer<typeof reviewSchema>;

export async function createReview(
  input: CreateReviewInput
): Promise<ActionResult<{ reviewId: string }>> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "You must be signed in." };
  }

  const tooFast = await guardAction(session.user.id, "create");
  if (tooFast) return tooFast;

  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Invalid input." };
  }

  const { gameId, gameSlug, body, hasSpoilers, isPrivate } = parsed.data;
  const userId = session.user.id;

  try {
    // Anti-spam: refused text is never saved or announced
    const verdict = await guardReview({ userId, gameId, body, isPrivate });
    if (!verdict.ok) return { success: false, error: verdict.message };

    // One review per user per game; its rating comes from the game log
    const review = await withRelease(verdict, () => saveReview({ userId, gameId, body, hasSpoilers, isPrivate }));
    // @mentions follow the text (never fails the review)
    await syncReviewMentions({ reviewId: review.id, authorId: userId, gameId, text: body, isPrivate });

    // Record activity (only for public reviews)
    if (isPrivate) {
      // A review made private must disappear from followers' cached feeds
      await invalidateAuthorFeeds(userId);
    } else {
      await recordActivity({
        userId,
        type: "POST_REVIEW",
        gameId,
        reviewId: review.id,
        metadata: { hasSpoilers },
        bump: review.isNew,
      });
    }

    // Invalidate caches
    if (session.user.username) invalidateUser(session.user.username);
    invalidateGame(gameSlug);

    return { success: true, data: { reviewId: review.id } };
  } catch (error) {
    console.error("Failed to create review:", error);
    return { success: false, error: "Failed to post review. Please try again." };
  }
}

export async function deleteReview(
  reviewId: string
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "You must be signed in." };
  }

  const tooFast = await guardAction(session.user.id);
  if (tooFast) return tooFast;

  try {
    const review = await prisma.review.findUnique({
      where: { id: reviewId },
      include: { game: { select: { slug: true } } },
    });

    if (!review || review.userId !== session.user.id) {
      return { success: false, error: "Review not found." };
    }

    // Soft delete — preserves comment threads, keeps data for moderation
    await prisma.review.update({
      where: { id: reviewId },
      data: { deletedAt: new Date() },
    });

    await invalidateAuthorFeeds(session.user.id);
    if (session.user.username) invalidateUser(session.user.username);
    invalidateGame(review.game.slug);

    return { success: true, data: undefined };
  } catch (error) {
    console.error("Failed to delete review:", error);
    return { success: false, error: "Failed to delete. Please try again." };
  }
}

export async function toggleReviewLike(
  reviewId: string
): Promise<ActionResult<{ liked: boolean }>> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "You must be signed in." };
  }

  const tooFast = await guardAction(session.user.id);
  if (tooFast) return tooFast;

  const userId = session.user.id;

  try {
    const existing = await prisma.reviewLike.findUnique({
      where: { userId_reviewId: { userId, reviewId } },
    });

    if (existing) {
      await prisma.reviewLike.delete({
        where: { userId_reviewId: { userId, reviewId } },
      });
      return { success: true, data: { liked: false } };
    }

    // New likes only on reviews the viewer can see, and never across a block
    const target = await prisma.review.findUnique({
      where: { id: reviewId },
      select: { userId: true, isPrivate: true, deletedAt: true },
    });
    if (
      !target ||
      !canViewReview(target, userId) ||
      (target.userId !== userId && (await isBlockedEitherWay(userId, target.userId)))
    ) {
      return { success: false, error: "Review not found." };
    }

    await prisma.reviewLike.create({
      data: { userId, reviewId },
    });

    // Notify the review author (skip soft-deleted reviews)
    const review = await prisma.review.findUnique({
      where: { id: reviewId, deletedAt: null },
      include: {
        user: { select: { id: true, username: true } },
        game: { select: { title: true } },
      },
    });

    if (!review) {
      // Review was deleted — undo the like we just created
      await prisma.reviewLike.delete({ where: { userId_reviewId: { userId, reviewId } } }).catch(() => null);
      return { success: false, error: "Review not found." };
    }

    if (review.userId !== userId) {
      const liker = await prisma.user.findUnique({
        where: { id: userId },
        select: { username: true, displayName: true, name: true, avatarUrl: true, image: true },
      });

      await enqueueJob({
        type: "send-notification",
        payload: {
          recipientId: review.userId,
          type: "REVIEW_LIKED",
          actorId: userId,
          actorName: liker?.displayName ?? liker?.name ?? liker?.username ?? "Someone",
          actorAvatar: liker?.avatarUrl ?? liker?.image ?? undefined,
          message: `liked your review of ${review.game.title}`,
          linkUrl: `/reviews/${reviewId}`,
        },
      });
    }

    return { success: true, data: { liked: true } };
  } catch (error) {
    console.error("Failed to toggle like:", error);
    return { success: false, error: "Failed to update. Please try again." };
  }
}
