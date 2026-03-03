"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { recordActivity } from "@/server/queries/feed";
import { enqueueJob } from "@/server/jobs/queue";
import { invalidateUser, invalidateGame } from "@/lib/cache";
import type { CompletionStatus } from "@/lib/db";

// ============================================================
// Game Log Server Actions
// These are called directly from Client Components via form actions
// or React's useTransition + startTransition.
// ============================================================

const logGameSchema = z.object({
  gameId: z.string().cuid(),
  gameSlug: z.string().min(1).max(150).trim(),    // For cache invalidation
  status: z.enum([
    "PLAYING",
    "BEATEN",
    "COMPLETED",
    "DROPPED",
    "WANT_TO_PLAY",
    "BACKLOG",
    "SHELVED",
  ]),
  rating: z.number().min(0.5).max(5).multipleOf(0.5).nullable().optional(),
  playtimeMinutes: z.number().int().min(0).nullable().optional(),
  startDate: z.string().datetime().nullable().optional(),
  endDate: z.string().datetime().nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  isPrivate: z.boolean().optional(),
  platformIds: z.array(z.number().int()).optional(),
});

export type LogGameInput = z.infer<typeof logGameSchema>;

export type ActionResult<T = void> =
  | { success: true; data: T }
  | { success: false; error: string };

// Create or update a game log (upsert)
export async function logGame(
  input: LogGameInput
): Promise<ActionResult<{ logId: string }>> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "You must be signed in." };
  }

  const parsed = logGameSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Invalid input." };
  }

  const { gameId, gameSlug, status, rating, playtimeMinutes, startDate, endDate, notes, isPrivate, platformIds } =
    parsed.data;
  const userId = session.user.id;

  try {
    // Check if a log already exists
    const existing = await prisma.gameLog.findUnique({
      where: { userId_gameId: { userId, gameId } },
      select: { id: true, status: true, rating: true },
    });

    let logId: string;
    let isNew: boolean;

    if (existing) {
      // Update existing log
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
          // Only include replayCount when switching back to PLAYING — omit entirely otherwise
          // (passing replayCount: {} to Prisma is invalid and throws at runtime)
          ...(existing.status !== "PLAYING" && status === "PLAYING"
            ? { replayCount: { increment: 1 } }
            : {}),
        },
      });
      logId = existing.id;
      isNew = false;
    } else {
      // Create new log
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

    // Update platform associations if provided
    if (platformIds && platformIds.length > 0) {
      await prisma.gameLogPlatform.deleteMany({ where: { gameLogId: logId } });
      await prisma.gameLogPlatform.createMany({
        data: platformIds.map((platformId) => ({ gameLogId: logId, platformId })),
        skipDuplicates: true,
      });
    }

    // If rating changed, enqueue a background job to update denormalized stats
    const ratingChanged = existing?.rating !== (rating ?? null);
    if (ratingChanged && !isPrivate) {
      await enqueueJob({
        type: "update-game-ratings",
        payload: { gameId },
      });
    }

    // Record activity (only for non-private logs)
    if (!isPrivate) {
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

    // Invalidate caches
    if (session.user.username) {
      invalidateUser(session.user.username);
    }
    invalidateGame(gameSlug);

    return { success: true, data: { logId } };
  } catch (error) {
    console.error("Failed to log game:", error);
    return { success: false, error: "Failed to save. Please try again." };
  }
}

// Delete a game log
export async function deleteGameLog(
  logId: string
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "You must be signed in." };
  }

  try {
    const log = await prisma.gameLog.findUnique({
      where: { id: logId },
      include: { game: { select: { slug: true, id: true } } },
    });

    if (!log || log.userId !== session.user.id) {
      return { success: false, error: "Log not found." };
    }

    await prisma.gameLog.delete({ where: { id: logId } });

    // Update rating stats after deletion
    await enqueueJob({
      type: "update-game-ratings",
      payload: { gameId: log.gameId },
    });

    if (session.user.username) invalidateUser(session.user.username);
    invalidateGame(log.game.slug);

    return { success: true, data: undefined };
  } catch (error) {
    console.error("Failed to delete game log:", error);
    return { success: false, error: "Failed to delete. Please try again." };
  }
}
