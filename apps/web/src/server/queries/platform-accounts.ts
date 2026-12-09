import { cache } from "react";
import { prisma } from "@/lib/prisma";
import type { ExternalPlatform, Prisma } from "@/lib/db";

// ============================================================
// Platform Account Queries
// ============================================================

// Get all platform accounts for a user
export const getUserPlatformAccounts = cache(async (userId: string) => {
  return prisma.platformAccount.findMany({
    where: { userId },
    select: {
      id: true,
      platform: true,
      externalId: true,
      username: true,
      isPublic: true,
      syncedAt: true,
      createdAt: true,
    },
    orderBy: { platform: "asc" },
  });
});

// Get all achievements for a game across all platforms (for game page)
export const getAllUserAchievementsForGame = cache(
  async (userId: string, gameId: string) => {
    const achievements = await prisma.achievement.findMany({
      where: { gameId },
      include: {
        userAchievements: {
          where: { userId },
          select: { earnedAt: true, isSpoiler: true },
        },
      },
      orderBy: [{ platform: "asc" }, { isRare: "desc" }, { title: "asc" }],
    });

    return achievements.map((a) => ({
      ...a,
      earned: a.userAchievements.length > 0,
      earnedAt: a.userAchievements[0]?.earnedAt ?? null,
      isSpoiler: a.userAchievements[0]?.isSpoiler ?? false,
    }));
  }
);

// Get all user achievements, paginated, optionally filtered by platform.
//
// Visibility: unless `viewerIsOwner` is true, only achievements from platforms the
// user has made public (PlatformAccount.isPublic) are returned, and games the user
// logged as private are left out. The default is the restrictive one, so a caller
// that forgets to pass the viewer cannot leak data.
export async function getUserAchievementsPage(
  userId: string,
  opts: {
    platform?: ExternalPlatform;
    cursor?: string;
    limit?: number;
    viewerIsOwner?: boolean;
  } = {}
) {
  const limit = opts.limit ?? 30;
  const empty = { data: [], hasMore: false, nextCursor: undefined };

  let achievementFilter: Prisma.AchievementWhereInput | undefined;

  if (opts.viewerIsOwner) {
    achievementFilter = opts.platform ? { platform: opts.platform } : undefined;
  } else {
    const publicAccounts = await prisma.platformAccount.findMany({
      where: { userId, isPublic: true },
      select: { platform: true },
    });
    const publicPlatforms = publicAccounts.map((a) => a.platform);

    if (opts.platform && !publicPlatforms.includes(opts.platform)) return empty;
    if (publicPlatforms.length === 0) return empty;

    achievementFilter = {
      platform: opts.platform ?? { in: publicPlatforms },
      game: { gameLogs: { none: { userId, isPrivate: true } } },
    };
  }

  const items = await prisma.userAchievement.findMany({
    where: {
      userId,
      ...(achievementFilter ? { achievement: achievementFilter } : {}),
    },
    include: {
      achievement: {
        include: { game: { select: { id: true, slug: true, title: true, coverUrl: true } } },
      },
    },
    orderBy: { earnedAt: "desc" },
    take: limit + 1,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
  });

  const hasMore = items.length > limit;
  const data = hasMore ? items.slice(0, limit) : items;
  const nextCursor = hasMore ? data[data.length - 1]?.id : undefined;

  return { data, hasMore, nextCursor };
}
