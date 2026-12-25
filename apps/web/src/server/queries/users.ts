import { prisma } from "@/lib/prisma";
import { MENTIONS_SELECT } from "@/lib/mentions";
import { cache } from "react";
import type { CompletionStatus } from "@/lib/db";

// ============================================================
// User Queries
// ============================================================

// Select shape for public user profile display
const publicUserSelect = {
  id: true,
  username: true,
  displayName: true,
  name: true,
  bio: true,
  avatarUrl: true,
  headerUrl: true,
  image: true,
  website: true,
  location: true,
  createdAt: true,
} as const;

// Select shape for minimal user references (in activity feed, review cards, etc.)
export const userMiniSelect = {
  id: true,
  username: true,
  displayName: true,
  name: true,
  avatarUrl: true,
  image: true,
} as const;

// Cached: get user by username — deduplicated per render
export const getUserByUsername = cache(async (username: string) => {
  return prisma.user.findUnique({
    where: { username },
    select: publicUserSelect,
  });
});

export const getUserById = cache(async (id: string) => {
  return prisma.user.findUnique({
    where: { id },
    select: publicUserSelect,
  });
});

// Get user profile stats (games logged, reviews written, following/follower counts)
export const getUserStats = cache(async (userId: string) => {
  const [
    gamesLogged,
    reviewsWritten,
    followerCount,
    followingCount,
    totalPlaytimeResult,
    avgRatingResult,
  ] = await Promise.all([
    prisma.gameLog.count({ where: { userId, isPrivate: false } }),
    prisma.review.count({ where: { userId, deletedAt: null, isPrivate: false } }),
    prisma.follow.count({ where: { followingId: userId } }),
    prisma.follow.count({ where: { followerId: userId } }),

    // Total playtime across all logged games
    prisma.gameLog.aggregate({
      where: { userId, isPrivate: false },
      _sum: { playtimeMinutes: true },
    }),

    // Average rating given
    prisma.gameLog.aggregate({
      where: { userId, rating: { not: null }, isPrivate: false },
      _avg: { rating: true },
    }),
  ]);

  return {
    gamesLogged,
    reviewsWritten,
    followerCount,
    followingCount,
    totalPlaytimeMinutes: totalPlaytimeResult._sum.playtimeMinutes ?? 0,
    avgRating: avgRatingResult._avg.rating ?? null,
  };
});

// Check if the current viewer follows a target user
export async function isFollowing(
  followerId: string,
  followingId: string
): Promise<boolean> {
  if (followerId === followingId) return false;
  const follow = await prisma.follow.findUnique({
    where: { followerId_followingId: { followerId, followingId } },
    select: { followerId: true },
  });
  return !!follow;
}

// Get paginated list of a user's followers
export async function getUserFollowers(
  userId: string,
  cursor?: Date | null,
  limit = 20
) {
  return prisma.follow.findMany({
    where: {
      followingId: userId,
      ...(cursor ? { createdAt: { lt: cursor } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit + 1,
    select: {
      createdAt: true,
      follower: { select: userMiniSelect },
    },
  });
}

// Get paginated list of users a user follows
export async function getUserFollowing(
  userId: string,
  cursor?: Date | null,
  limit = 20
) {
  return prisma.follow.findMany({
    where: {
      followerId: userId,
      ...(cursor ? { createdAt: { lt: cursor } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit + 1,
    select: {
      createdAt: true,
      following: { select: userMiniSelect },
    },
  });
}

export const PROFILE_LOGS_PAGE_SIZE = 24;

const platformBadgeSelect = {
  platform: { select: { name: true, abbreviation: true, slug: true } },
} as const;

// Get paginated game logs for a user's profile page.
// Pass includePrivate only when the viewer is the owner.
export async function getUserGameLogs(
  userId: string,
  opts: {
    cursor?: Date | null;
    limit?: number;
    status?: CompletionStatus;
    includePrivate?: boolean;
  } = {}
) {
  const { cursor, limit = PROFILE_LOGS_PAGE_SIZE, status, includePrivate = false } = opts;

  return prisma.gameLog.findMany({
    where: {
      userId,
      isPrivate: includePrivate ? undefined : false,
      ...(status ? { status } : {}),
      ...(cursor ? { createdAt: { lt: cursor } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit + 1,
    // Selected field by field: these rows are sent to the browser, and logs
    // also hold private notes
    select: {
      id: true,
      status: true,
      rating: true,
      isPrivate: true,
      createdAt: true,
      platforms: { select: platformBadgeSelect },
      game: {
        select: {
          id: true,
          slug: true,
          title: true,
          coverUrl: true,
          releaseDate: true,
          avgRating: true,
          ratingCount: true,
        },
      },
    },
  });
}

// Get paginated reviews written by a user (for profile page)
export async function getUserReviews(
  userId: string,
  opts: { cursor?: Date | null; limit?: number } = {}
) {
  const { cursor, limit = 20 } = opts;

  return prisma.review.findMany({
    where: {
      userId,
      deletedAt: null,
      isPrivate: false,
      ...(cursor ? { publishedAt: { lt: cursor } } : {}),
    },
    orderBy: { publishedAt: "desc" },
    take: limit + 1,
    select: {
      id: true,
      body: true,
      rating: true,
      hasSpoilers: true,
      publishedAt: true,
      _count: { select: { likes: true, comments: true } },
      ...MENTIONS_SELECT,
      game: {
        select: { id: true, slug: true, title: true, coverUrl: true },
      },
    },
  });
}

// Check if a username is available
export async function isUsernameAvailable(username: string): Promise<boolean> {
  const existing = await prisma.user.findUnique({
    where: { username },
    select: { id: true },
  });
  return !existing;
}
