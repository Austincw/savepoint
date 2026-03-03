import { cache } from "react";
import { prisma } from "@/lib/prisma";
import type { ExternalPlatform } from "@/lib/db";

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

// Get a specific platform account for a user
export const getPlatformAccount = cache(
  async (userId: string, platform: ExternalPlatform) => {
    return prisma.platformAccount.findUnique({
      where: { userId_platform: { userId, platform } },
      select: {
        id: true,
        platform: true,
        externalId: true,
        username: true,
        accessToken: true,
        refreshToken: true,
        tokenExpiresAt: true,
        isPublic: true,
        syncedAt: true,
      },
    });
  }
);

// ============================================================
// Achievement Queries
// ============================================================

// Get all achievements for a game on a specific platform, with user's earned status
export const getUserAchievementsForGame = cache(
  async (userId: string, gameId: string, platform: ExternalPlatform) => {
    const achievements = await prisma.achievement.findMany({
      where: { gameId, platform },
      include: {
        userAchievements: {
          where: { userId },
          select: { earnedAt: true, isSpoiler: true },
        },
      },
      orderBy: [
        // Earned first, then by rarity (rarest first)
        { isRare: "desc" },
        { title: "asc" },
      ],
    });

    return achievements.map((a) => ({
      ...a,
      earned: a.userAchievements.length > 0,
      earnedAt: a.userAchievements[0]?.earnedAt ?? null,
      isSpoiler: a.userAchievements[0]?.isSpoiler ?? false,
    }));
  }
);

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

// Progress summary: how many achievements user has earned for a game
export const getUserAchievementProgressForGame = cache(
  async (userId: string, gameId: string) => {
    const [total, earned] = await Promise.all([
      prisma.achievement.count({ where: { gameId } }),
      prisma.userAchievement.count({
        where: {
          userId,
          achievement: { gameId },
        },
      }),
    ]);

    return { total, earned };
  }
);

// Get all user achievements, paginated, optionally filtered by platform
export async function getUserAchievementsPage(
  userId: string,
  opts: {
    platform?: ExternalPlatform;
    cursor?: string;
    limit?: number;
  } = {}
) {
  const limit = opts.limit ?? 30;

  const items = await prisma.userAchievement.findMany({
    where: {
      userId,
      ...(opts.platform
        ? { achievement: { platform: opts.platform } }
        : {}),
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

// Achievement stats for a user's profile
export const getUserAchievementStats = cache(async (userId: string) => {
  const [total, rare] = await Promise.all([
    prisma.userAchievement.count({ where: { userId } }),
    prisma.userAchievement.count({
      where: { userId, achievement: { isRare: true } },
    }),
  ]);

  // Breakdown by platform
  const platformBreakdown = await prisma.userAchievement.groupBy({
    by: ["platformAccountId"],
    where: { userId },
    _count: { _all: true },
  });

  return { total, rare, platformBreakdown };
});
