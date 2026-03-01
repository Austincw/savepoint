import { prisma } from "@/lib/prisma";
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

// Get paginated game logs for a user's profile page
export async function getUserGameLogs(
  userId: string,
  opts: {
    cursor?: Date | null;
    limit?: number;
    status?: CompletionStatus;
    isPrivate?: boolean;
  } = {}
) {
  const { cursor, limit = 24, status, isPrivate = false } = opts;

  return prisma.gameLog.findMany({
    where: {
      userId,
      isPrivate: isPrivate ? undefined : false,
      ...(status ? { status } : {}),
      ...(cursor ? { createdAt: { lt: cursor } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit + 1,
    include: {
      game: {
        select: {
          id: true,
          slug: true,
          title: true,
          coverUrl: true,
          releaseDate: true,
          avgRating: true,
          ratingCount: true,
          platforms: {
            include: { platform: { select: { name: true, abbreviation: true, slug: true } } },
            take: 3,
          },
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

// Get IDs of all users a given user follows (for feed generation)
export async function getFollowingIds(userId: string): Promise<string[]> {
  const follows = await prisma.follow.findMany({
    where: { followerId: userId },
    select: { followingId: true },
    take: 1000, // Cap to prevent unbounded IN clauses in feed queries
  });
  return follows.map((f: { followingId: string }) => f.followingId);
}
