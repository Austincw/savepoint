import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { refreshGameRatingStats } from "@/server/igdb/sync";
import { prisma } from "@/lib/prisma";
import { publicRatingChanged } from "@/lib/ratings";
import { recordActivity, invalidateAuthorFeeds } from "@/server/queries/feed";
import { syncReviewRating } from "@/server/reviews/save-review";
import { invalidateUser, invalidateGame } from "@/lib/cache";
import { z } from "zod";
import type { CompletionStatus } from "@/lib/db";

// ============================================================
// POST /api/logs
// Create or update a game log. Supports both web (cookie session)
// and mobile (Bearer JWT) auth via getSessionUser().
//
// Rate limit: "writes" — 30 writes/min per user ID.
// ============================================================

export const runtime = "nodejs";

const logSchema = z.object({
  gameId: z.string().cuid(),
  gameSlug: z.string().min(1).max(150).trim(),
  status: z.enum(["PLAYING", "BEATEN", "COMPLETED", "DROPPED", "WANT_TO_PLAY", "BACKLOG", "SHELVED"]),
  rating: z.number().min(0.5).max(5).multipleOf(0.5).nullable().optional(),
  playtimeMinutes: z.number().int().min(0).nullable().optional(),
  startDate: z.string().datetime().nullable().optional(),
  endDate: z.string().datetime().nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  isPrivate: z.boolean().optional(),
  platformIds: z.array(z.number().int()).optional(),
});

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "You must be signed in to log a game." }, { status: 401 });
  }

  const limited = await withRateLimit(req, "writes", user.id);
  if (limited) return limited;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = logSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input." }, { status: 422 });
  }

  const { gameId, gameSlug, status, rating, playtimeMinutes, startDate, endDate, notes, isPrivate, platformIds } =
    parsed.data;
  const userId = user.id;

  try {
    const existing = await prisma.gameLog.findUnique({
      where: { userId_gameId: { userId, gameId } },
      select: { id: true, status: true, rating: true, isPrivate: true },
    });

    let logId: string;
    let isNew: boolean;

    if (existing) {
      await prisma.gameLog.update({
        where: { id: existing.id },
        data: {
          status: status as CompletionStatus,
          rating: rating ?? null,
          playtimeMinutes: playtimeMinutes ?? null,
          startDate: startDate ? new Date(startDate) : null,
          endDate: endDate ? new Date(endDate) : null,
          notes: notes ?? null,
          isPrivate: isPrivate ?? false,
          ...(existing.status !== "PLAYING" && status === "PLAYING"
            ? { replayCount: { increment: 1 } }
            : {}),
        },
      });
      logId = existing.id;
      isNew = false;
    } else {
      const newLog = await prisma.gameLog.create({
        data: {
          userId,
          gameId,
          status: status as CompletionStatus,
          rating: rating ?? null,
          playtimeMinutes: playtimeMinutes ?? null,
          startDate: startDate ? new Date(startDate) : null,
          endDate: endDate ? new Date(endDate) : null,
          notes: notes ?? null,
          isPrivate: isPrivate ?? false,
        },
      });
      logId = newLog.id;
      isNew = true;
    }

    if (platformIds) {
      await prisma.gameLogPlatform.deleteMany({ where: { gameLogId: logId } });
      await prisma.gameLogPlatform.createMany({
        data: platformIds.map((platformId) => ({ gameLogId: logId, platformId })),
        skipDuplicates: true,
      });
    }

    // The user's review shows the log's rating, so keep it in step
    await syncReviewRating(userId, gameId, { rating: rating ?? null, isPrivate: isPrivate ?? false });

    const ratingChanged = publicRatingChanged(existing, { rating, isPrivate });
    if (ratingChanged) {
      await refreshGameRatingStats(gameId);
    }

    if (isPrivate) {
      await invalidateAuthorFeeds(userId);
    } else {
      await recordActivity({
        userId,
        type: isNew ? "LOG_GAME" : "UPDATE_STATUS",
        gameId,
        gameLogId: logId,
        metadata: {
          status,
          rating: rating ?? null,
          previousStatus: existing?.status ?? null,
          playtimeMinutes: playtimeMinutes ?? null,
        },
      });
    }

    if (user.username) invalidateUser(user.username);
    invalidateGame(gameSlug);

    return NextResponse.json({ success: true, data: { logId } });
  } catch (error) {
    console.error("[/api/logs POST] Unexpected error:", error);
    return NextResponse.json({ error: "An unexpected error occurred." }, { status: 500 });
  }
}

// ============================================================
// DELETE /api/logs?logId=<id>
// ============================================================

export async function DELETE(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const logId = req.nextUrl.searchParams.get("logId");
  if (!logId) {
    return NextResponse.json({ error: "logId is required" }, { status: 400 });
  }

  try {
    const log = await prisma.gameLog.findUnique({
      where: { id: logId },
      include: { game: { select: { slug: true, id: true } } },
    });

    if (!log || log.userId !== user.id) {
      return NextResponse.json({ error: "Log not found." }, { status: 404 });
    }

    await prisma.gameLog.delete({ where: { id: logId } });
    await syncReviewRating(user.id, log.gameId, { rating: null, isPrivate: false });
    await invalidateAuthorFeeds(user.id);

    await refreshGameRatingStats(log.gameId);

    if (user.username) invalidateUser(user.username);
    invalidateGame(log.game.slug);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[/api/logs DELETE] Unexpected error:", error);
    return NextResponse.json({ error: "An unexpected error occurred." }, { status: 500 });
  }
}
