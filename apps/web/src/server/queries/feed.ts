import { prisma } from "@/lib/prisma";
import { getCachedFeed, setCachedFeed } from "@/lib/cache";
import { buildPaginatedResult, decodeCursor } from "@/lib/pagination";
import type { ActivityType } from "@/lib/db";
import { Prisma } from "@/lib/db";

// ============================================================
// Activity Feed Queries
//
// Strategy: Fan-out on READ with Redis cache
//
// When a user views their feed:
// 1. Check Redis cache (TTL: 5 minutes)
// 2. Cache miss: query Activity table for all followed users, cache result
//
// When any user publishes an activity:
// - Their followers' feed caches are invalidated (see invalidateFollowerFeeds)
//
// This scales well until ~50k followers per user (the "celebrity problem").
// At that point, switch to fan-out on WRITE for non-celeb users and
// fan-out on READ for high-follower accounts (hybrid approach).
// The interface here already supports that — callers don't see the strategy.
//
// Includes the viewer's own activity in the feed (Letterboxd behavior).
// ============================================================

// The minimal select shape for an activity item
// Keep this small — feed pages render many items
const activitySelect = {
  id: true,
  type: true,
  metadata: true,
  createdAt: true,
  targetUserId: true,
  user: {
    select: {
      id: true,
      username: true,
      displayName: true,
      name: true,
      avatarUrl: true,
      image: true,
    },
  },
  game: {
    select: {
      id: true,
      slug: true,
      title: true,
      coverUrl: true,
    },
  },
  review: {
    select: {
      id: true,
      body: true,
      rating: true,
      hasSpoilers: true,
      _count: { select: { likes: true } },
    },
  },
  list: {
    select: {
      id: true,
      title: true,
      _count: { select: { entries: true } },
    },
  },
} as const;

export type ActivityItem = Awaited<ReturnType<typeof getFeedPage>>["items"][number];

// Get a page of the activity feed for a user
// Uses Redis cache for the first page; subsequent pages (cursor present) go direct to DB
export async function getFeedPage(
  userId: string,
  cursor?: string | null,
  limit = 20
) {
  const decodedCursor = decodeCursor(cursor);

  // Cache only the first page (no cursor) — it's the most commonly fetched
  if (!decodedCursor) {
    const cached = await getCachedFeed<Awaited<ReturnType<typeof queryFeedPage>>>(userId);
    if (cached) {
      // The cached value was JSON-stringified, so dates are strings — parse them
      return buildPaginatedResult(
        cached.map((a: { createdAt: string | Date; [key: string]: unknown }) => ({
          ...a,
          createdAt: new Date(a.createdAt),
        })) as Awaited<ReturnType<typeof queryFeedPage>>,
        limit
      );
    }
  }

  const followRecords = await prisma.follow.findMany({
    where: { followerId: userId },
    select: { followingId: true, createdAt: true },
  });

  const activities = await queryFeedPage(userId, followRecords, decodedCursor, limit + 1);

  if (!decodedCursor) {
    // Cache the raw first page for future requests
    await setCachedFeed(userId, activities);
  }

  return buildPaginatedResult(activities, limit);
}

const LOG_TYPES: ActivityType[] = ["LOG_GAME", "UPDATE_STATUS"];
const LIST_TYPES: ActivityType[] = ["CREATE_LIST", "ADD_TO_LIST", "LIKE_LIST"];
const REVIEW_TYPES: ActivityType[] = ["POST_REVIEW", "LIKE_REVIEW"];

async function queryFeedPage(
  userId: string,
  followRecords: { followingId: string; createdAt: Date }[],
  cursor: Date | null,
  limit: number
) {
  // Own activity — no follow-date restriction, just cursor pagination
  const ownCondition: Prisma.ActivityWhereInput = {
    userId,
    // Your own private items show; ones that were deleted don't
    AND: [
      { OR: [{ type: { notIn: LOG_TYPES } }, { gameLog: { isNot: null } }] },
      { OR: [{ type: { notIn: LIST_TYPES } }, { list: { isNot: null } }] },
      { OR: [{ type: { notIn: REVIEW_TYPES } }, { review: { is: { deletedAt: null } } }] },
    ],
    ...(cursor ? { createdAt: { lt: cursor } } : {}),
  };

  // Per-followed-user: only activity that occurred AFTER the follow, so new
  // follows don't flood the feed with old history.
  const followConditions: Prisma.ActivityWhereInput[] = followRecords.map((f) => ({
    userId: f.followingId,
    // Fail closed: an activity about a log, list or review is shown only while that thing
    // still exists and is public (deleting it nulls the link, which must NOT mean "visible")
    AND: [
      { OR: [{ type: { notIn: LOG_TYPES } }, { gameLog: { is: { isPrivate: false } } }] },
      { OR: [{ type: { notIn: LIST_TYPES } }, { list: { is: { isPublic: true } } }] },
      { OR: [{ type: { notIn: REVIEW_TYPES } }, { review: { is: { isPrivate: false, deletedAt: null } } }] },
    ],
    createdAt: {
      gte: f.createdAt,
      ...(cursor ? { lt: cursor } : {}),
    },
  }));

  return prisma.activity.findMany({
    where: { OR: [ownCondition, ...followConditions] },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: activitySelect,
  });
}

// Record activity, then invalidate relevant feed caches.
//
// Deduplication strategy (prevents feed clutter):
// - LOG_GAME / UPDATE_STATUS: upsert on (userId, gameId) — bumps the single
//   "playing X" card to the top of the feed instead of spamming duplicates.
// - POST_REVIEW: one entry per review. Editing it only refreshes its details;
//   it moves to the top only when `bump` is true (a new or re-posted review).
// - All other types (FOLLOW_USER, LIKE_REVIEW, CREATE_LIST, etc.): always
//   create a new row — these are distinct one-off events.
export async function recordActivity(data: {
  userId: string;
  type: ActivityType;
  gameId?: string;
  reviewId?: string;
  listId?: string;
  gameLogId?: string;
  targetUserId?: string;
  metadata?: Record<string, unknown>;
  bump?: boolean;
}) {
  const { bump, ...row } = data;
  const meta = data.metadata as Prisma.InputJsonValue | undefined;

  if ((data.type === "LOG_GAME" || data.type === "UPDATE_STATUS") && data.gameId) {
    // Find the most recent log activity for this user + game (either type)
    const existing = await prisma.activity.findFirst({
      where: {
        userId: data.userId,
        gameId: data.gameId,
        type: { in: ["LOG_GAME", "UPDATE_STATUS"] },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });

    if (existing) {
      // Bump to top: refresh timestamp + update type/metadata to reflect latest state
      await prisma.activity.update({
        where: { id: existing.id },
        data: {
          type: data.type,
          metadata: meta,
          createdAt: new Date(),
          ...(data.gameLogId ? { gameLogId: data.gameLogId } : {}),
        },
      });
    } else {
      await prisma.activity.create({ data: { ...row, metadata: meta } });
    }
  } else if (data.type === "POST_REVIEW" && data.reviewId) {
    // Editing a review must not re-announce it: keep its place in the feed
    const existing = await prisma.activity.findFirst({
      where: { userId: data.userId, reviewId: data.reviewId, type: "POST_REVIEW" },
      select: { id: true },
    });

    if (existing) {
      await prisma.activity.update({
        where: { id: existing.id },
        data: { metadata: meta, ...(bump ? { createdAt: new Date() } : {}) },
      });
    } else {
      await prisma.activity.create({ data: { ...row, metadata: meta } });
    }
  } else {
    // Follows, list creation, likes — always distinct events
    await prisma.activity.create({ data: { ...row, metadata: meta } });
  }

  await invalidateAuthorFeeds(data.userId);
}

// Drop the cached first feed page of a user and all their followers
export async function invalidateAuthorFeeds(authorId: string) {
  const followers = await prisma.follow.findMany({
    where: { followingId: authorId },
    select: { followerId: true },
  });

  const { invalidateFollowerFeeds } = await import("@/lib/cache");
  await invalidateFollowerFeeds([authorId, ...followers.map((f: { followerId: string }) => f.followerId)]);
}
