"use server";

import { auth } from "@/lib/auth";
import { refreshGameRatingStats } from "@/server/igdb/sync";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { recordActivity } from "@/server/queries/feed";
import { enqueueJob } from "@/server/jobs/queue";
import { invalidateUser, invalidateGame } from "@/lib/cache";
import type { ActionResult } from "./log-game";

const reviewSchema = z.object({
  gameId: z.string().cuid(),
  gameSlug: z.string().min(1).max(150).trim(),
  body: z.string().min(1).max(10000).trim(),
  rating: z.number().min(0.5).max(5).multipleOf(0.5).nullable().optional(),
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

  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Invalid input." };
  }

  const { gameId, gameSlug, body, rating, hasSpoilers, isPrivate } = parsed.data;
  const userId = session.user.id;

  try {
    // Upsert: one review per user per game
    const review = await prisma.review.upsert({
      where: { userId_gameId: { userId, gameId } },
      create: {
        userId,
        gameId,
        body,
        rating: rating ?? null,
        hasSpoilers,
        isPrivate,
      },
      update: {
        body,
        rating: rating ?? null,
        hasSpoilers,
        isPrivate,
        updatedAt: new Date(),
      },
    });

    // If rating is included, update game log rating too (keep them in sync)
    if (rating !== undefined && rating !== null) {
      const existingLog = await prisma.gameLog.findUnique({
        where: { userId_gameId: { userId, gameId } },
        select: { id: true },
      });
      if (existingLog) {
        await prisma.gameLog.update({
          where: { id: existingLog.id },
          data: { rating },
        });
      }
      // Update denormalized rating stats
      await refreshGameRatingStats(gameId);
    }

    // Record activity (only for public reviews)
    if (!isPrivate) {
      await recordActivity({
        userId,
        type: "POST_REVIEW",
        gameId,
        reviewId: review.id,
        metadata: { rating: rating ?? null, hasSpoilers },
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
