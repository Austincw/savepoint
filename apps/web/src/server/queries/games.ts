import { prisma } from "@/lib/prisma";
import { MENTIONS_SELECT } from "@/lib/mentions";
import { compareTrending, RECENT_WINDOW_DAYS } from "@/lib/trending-rank";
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
      ...MENTIONS_SELECT,
    },
  });
}

// Trending on Savepoint. This gathers the numbers; the ranking rules live in
// lib/trending-rank.ts.
export async function getTrendingGames(limit = 20) {
  const since = new Date(Date.now() - RECENT_WINDOW_DAYS * 24 * 60 * 60 * 1000);

  const countPlayers = async (createdAt?: { gte: Date }) => {
    const rows = await prisma.gameLog.groupBy({
      by: ["gameId"],
      where: { isPrivate: false, createdAt },
      _count: { gameId: true },
    });
    return new Map(rows.map((r) => [r.gameId, r._count.gameId]));
  };
  const [total, recent] = await Promise.all([countPlayers(), countPlayers({ gte: since })]);

  // Rank on a few columns first, then load card data for the winners only
  const candidates = await prisma.game.findMany({
    where: { OR: [{ id: { in: [...total.keys()] } }, { ratingCount: { gte: 1 } }] },
    select: { id: true, ratingCount: true, hypes: true, avgRating: true },
  });
  const topIds = candidates
    .map((g) => ({
      id: g.id,
      totalPlayers: total.get(g.id) ?? 0,
      recentPlayers: recent.get(g.id) ?? 0,
      ratingCount: g.ratingCount,
      hypes: g.hypes ?? 0,
      avgRating: g.avgRating ?? 0,
    }))
    .sort(compareTrending)
    .slice(0, limit)
    .map((g) => g.id);

  const games = await prisma.game.findMany({
    where: { id: { in: topIds } },
    include: gameCardInclude,
  });
  return games.sort((a, b) => topIds.indexOf(a.id) - topIds.indexOf(b.id));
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
