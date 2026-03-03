import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";
import { recordActivity } from "@/server/queries/feed";
import { enqueueJob } from "@/server/jobs/queue";
import { invalidateUser, invalidateGame } from "@/lib/cache";
import { z } from "zod";

export const runtime = "nodejs";

const reviewSchema = z.object({
  gameId: z.string().cuid(),
  gameSlug: z.string().min(1).max(150).trim(),
  body: z.string().min(1).max(10000).trim(),
  rating: z.number().min(0.5).max(5).multipleOf(0.5).nullable().optional(),
  hasSpoilers: z.boolean().default(false),
  isPrivate: z.boolean().default(false),
});

// POST /api/reviews — create or update a review (one per user per game)
export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "writes", user.id);
  if (limited) return limited;

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid input." }, { status: 422 });

  const { gameId, gameSlug, body: reviewBody, rating, hasSpoilers, isPrivate } = parsed.data;
  const userId = user.id;

  try {
    const review = await prisma.review.upsert({
      where: { userId_gameId: { userId, gameId } },
      create: { userId, gameId, body: reviewBody, rating: rating ?? null, hasSpoilers, isPrivate },
      update: { body: reviewBody, rating: rating ?? null, hasSpoilers, isPrivate, updatedAt: new Date() },
    });

    if (rating != null) {
      const existingLog = await prisma.gameLog.findUnique({
        where: { userId_gameId: { userId, gameId } },
        select: { id: true },
      });
      if (existingLog) {
        await prisma.gameLog.update({ where: { id: existingLog.id }, data: { rating } });
      }
      await enqueueJob({ type: "update-game-ratings", payload: { gameId } });
    }

    if (!isPrivate) {
      await recordActivity({ userId, type: "POST_REVIEW", gameId, reviewId: review.id, metadata: { rating: rating ?? null } });
    }

    if (user.username) invalidateUser(user.username);
    invalidateGame(gameSlug);

    return NextResponse.json({ success: true, data: { reviewId: review.id } }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/reviews]", error);
    return NextResponse.json({ error: "Failed to save review." }, { status: 500 });
  }
}
