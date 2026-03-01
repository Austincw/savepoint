import { prisma } from "@/lib/prisma";
import { cache } from "react";

// ============================================================
// Game List Queries
// ============================================================

// Select shape for list cards in grids/previews
const listCardSelect = {
  id: true,
  title: true,
  description: true,
  type: true,
  isPublic: true,
  isRanked: true,
  createdAt: true,
  updatedAt: true,
  _count: {
    select: { entries: true, likes: true },
  },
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
  // First 4 entries for cover preview
  entries: {
    orderBy: { position: "asc" as const },
    take: 4,
    select: {
      id: true,
      position: true,
      game: {
        select: {
          id: true,
          slug: true,
          title: true,
          coverUrl: true,
        },
      },
    },
  },
} as const;

export type ListCardData = Awaited<ReturnType<typeof getListById>>;

// Full list detail (all entries)
export const getListById = cache(async (listId: string) => {
  return prisma.gameList.findUnique({
    where: { id: listId },
    select: {
      id: true,
      title: true,
      description: true,
      type: true,
      isPublic: true,
      isRanked: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { entries: true, likes: true } },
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
      entries: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          position: true,
          note: true,
          addedAt: true,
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
      },
    },
  });
});

// Get all public lists for a user (profile page, lists tab)
export async function getUserLists(
  userId: string,
  opts: { includePrivate?: boolean; cursor?: Date | null; limit?: number } = {}
) {
  const { includePrivate = false, cursor, limit = 20 } = opts;

  return prisma.gameList.findMany({
    where: {
      userId,
      ...(includePrivate ? {} : { isPublic: true }),
      ...(cursor ? { createdAt: { lt: cursor } } : {}),
    },
    orderBy: { updatedAt: "desc" },
    take: limit + 1,
    select: listCardSelect,
  });
}

// Browse all public lists (discovery, sorted by likes)
export async function getPublicLists(
  opts: {
    cursor?: Date | null;
    limit?: number;
    sort?: "popular" | "recent";
  } = {}
) {
  const { limit = 20, sort = "recent" } = opts;

  const orderBy =
    sort === "popular"
      ? [{ likes: { _count: "desc" as const } }, { createdAt: "desc" as const }]
      : [{ createdAt: "desc" as const }];

  return prisma.gameList.findMany({
    where: { isPublic: true },
    orderBy,
    take: limit + 1,
    select: listCardSelect,
  });
}

// Get all public lists that contain a specific game (for game detail page)
export async function getListsByGame(gameId: string, limit = 5) {
  return prisma.gameList.findMany({
    where: {
      isPublic: true,
      entries: { some: { gameId } },
    },
    orderBy: { likes: { _count: "desc" } },
    take: limit,
    select: {
      id: true,
      title: true,
      _count: { select: { entries: true } },
      user: {
        select: {
          id: true,
          username: true,
          displayName: true,
          name: true,
        },
      },
    },
  });
}

// Check whether the viewer has liked a list
export async function isListLikedByUser(
  userId: string,
  listId: string
): Promise<boolean> {
  const like = await prisma.gameListLike.findUnique({
    where: { userId_listId: { userId, listId } },
    select: { userId: true },
  });
  return !!like;
}

// Check whether a specific game is in any of the viewer's lists
// Returns list IDs that contain the game
export async function getListIdsContainingGame(
  userId: string,
  gameId: string
): Promise<string[]> {
  const entries = await prisma.gameListEntry.findMany({
    where: {
      gameId,
      list: { userId },
    },
    select: { listId: true },
  });
  return entries.map((e) => e.listId);
}
