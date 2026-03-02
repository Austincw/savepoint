import { prisma } from "@/lib/prisma";
import { cache } from "react";

// ============================================================
// Game Queries
//
// These are the Prisma query functions used by Server Components.
// `cache()` from React deduplicates calls within the same render.
//
// All queries:
// - Select only needed fields (no SELECT *)
// - Use `include` deliberately (no accidental N+1)
// - Are tagged for Next.js ISR revalidation where appropriate
// ============================================================

// Include shape for a compact game card (used in grids/search results)
const gameCardInclude = {
  genres: { include: { genre: true } },
  platforms: { include: { platform: true } },
} as const;

// Include shape for a full game detail page
const gameDetailInclude = {
  genres: { include: { genre: true } },
  platforms: { include: { platform: true } },
  themes: { include: { theme: true } },
  gameModes: { include: { gameMode: true } },
  developers: { include: { company: true } },
  publishers: { include: { company: true } },
  franchises: { include: { franchise: true } },
  collections: { include: { collection: true } },
} as const;

// Cached: get game by slug — deduplicated within a single render tree
// This means if multiple Server Components on the same page call this,
// it only hits the DB once
export const getGameBySlug = cache(async (slug: string) => {
  return prisma.game.findUnique({
    where: { slug },
    include: gameDetailInclude,
  });
});

// Get a game's community stats (review count, log count, avg rating)
export const getGameStats = cache(async (gameId: string) => {
  const [logCount, reviewCount] = await Promise.all([
    prisma.gameLog.count({
      where: { gameId, isPrivate: false },
    }),
    prisma.review.count({
      where: { gameId, deletedAt: null, isPrivate: false },
    }),
  ]);

  return { logCount, reviewCount };
});

// Get the current user's log for a specific game (null = not logged)
export async function getUserGameLog(userId: string, gameId: string) {
  return prisma.gameLog.findUnique({
    where: { userId_gameId: { userId, gameId } },
    include: {
      platforms: { include: { platform: true } },
    },
  });
}

// Get the current user's review for a specific game (null = no review)
export async function getUserGameReview(userId: string, gameId: string) {
  return prisma.review.findUnique({
    where: {
      userId_gameId: { userId, gameId },
      deletedAt: null,
    },
    select: {
      id: true,
      rating: true,
      body: true,
      hasSpoilers: true,
      isPrivate: true,
      publishedAt: true,
      _count: { select: { likes: true, comments: true } },
    },
  });
}

// Get paginated reviews for a game
export async function getGameReviews(
  gameId: string,
  opts: {
    cursor?: Date | null;
    limit?: number;
    sort?: "recent" | "popular";
    excludeUserId?: string; // Used to show current user's review separately at top
  } = {}
) {
  const { cursor, limit = 20, sort = "recent", excludeUserId } = opts;

  const orderBy =
    sort === "popular"
      ? [
          { likes: { _count: "desc" as const } },
          { publishedAt: "desc" as const },
        ]
      : [{ publishedAt: "desc" as const }];

  return prisma.review.findMany({
    where: {
      gameId,
      deletedAt: null,
      isPrivate: false,
      userId: excludeUserId ? { not: excludeUserId } : undefined,
      ...(cursor && sort === "recent" ? { publishedAt: { lt: cursor } } : {}),
    },
    orderBy,
    take: limit + 1, // Fetch one extra to detect next page
    include: {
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
      _count: { select: { likes: true, comments: true } },
    },
  });
}

// Get trending games (cached in Redis separately, but this is the DB fallback)
export async function getTrendingGames(limit = 20) {
  return prisma.game.findMany({
    where: {
      ratingCount: { gte: 1 },
    },
    orderBy: [{ ratingCount: "desc" }, { hypes: "desc" }, { avgRating: "desc" }],
    take: limit,
    include: gameCardInclude,
  });
}

// Get recently logged games (for the home page / discovery)
export async function getRecentlyLoggedGames(limit = 20) {
  const recentLogs = await prisma.gameLog.findMany({
    where: { isPrivate: false },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      game: { include: gameCardInclude },
    },
    distinct: ["gameId"],
  });

  return recentLogs.map((l: { game: NonNullable<(typeof recentLogs)[number]["game"]> }) => l.game);
}

// Search games in local DB (fallback when IGDB is unavailable)
export async function searchGamesLocal(query: string, limit = 10) {
  if (!query || query.trim().length < 2) return [];
  return prisma.game.findMany({
    where: {
      title: { contains: query, mode: "insensitive" },
    },
    orderBy: [{ ratingCount: "desc" }, { igdbRating: "desc" }],
    take: limit,
    include: gameCardInclude,
  });
}

// Get multiple games by IDs (used after IGDB sync to return full records)
export async function getGamesByIds(ids: string[]) {
  return prisma.game.findMany({
    where: { id: { in: ids } },
    include: gameCardInclude,
  });
}
