import { prisma } from "@/lib/prisma";

// One review per user per game. The star rating belongs to the game log (it is what
// feeds a game's average), so a review only mirrors it for display.

interface LogRating {
  rating: number | null;
  isPrivate: boolean;
}

export function reviewRatingFromLog(log: LogRating | null): number | null {
  if (!log || log.isPrivate) return null;
  return log.rating;
}

export interface SaveReviewInput {
  userId: string;
  gameId: string;
  body: string;
  hasSpoilers: boolean;
  isPrivate: boolean;
}

export async function saveReview(input: SaveReviewInput): Promise<{ id: string; isNew: boolean }> {
  const { userId, gameId, body, hasSpoilers, isPrivate } = input;
  const key = { userId_gameId: { userId, gameId } };

  const [existing, log] = await Promise.all([
    prisma.review.findUnique({ where: key, select: { deletedAt: true } }),
    prisma.gameLog.findUnique({ where: key, select: { rating: true, isPrivate: true } }),
  ]);
  const rating = reviewRatingFromLog(log);
  const revived = !!existing?.deletedAt;

  const review = await prisma.review.upsert({
    where: key,
    create: { userId, gameId, body, rating, hasSpoilers, isPrivate },
    update: {
      body,
      rating,
      hasSpoilers,
      isPrivate,
      updatedAt: new Date(),
      // A deleted review is soft-deleted; writing a new one must bring the row back
      ...(revived ? { deletedAt: null, publishedAt: new Date() } : {}),
    },
    select: { id: true },
  });

  return { id: review.id, isNew: !existing || revived };
}

// Called when a game log's rating or privacy changes, to keep the review's copy in step
export async function syncReviewRating(userId: string, gameId: string, log: LogRating): Promise<void> {
  await prisma.review.updateMany({
    where: { userId, gameId, deletedAt: null },
    data: { rating: reviewRatingFromLog(log) },
  });
}
