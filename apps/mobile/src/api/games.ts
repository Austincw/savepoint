import { apiClient } from "./client";
import type { GameDetail, GameSummary, PaginatedResponse } from "@/types/api";

export async function searchGames(
  q: string
): Promise<{ games: GameSummary[] }> {
  // /api/search returns { games, users, lists } — we only need games
  const { data } = await apiClient.get<{ games: GameSummary[] }>(
    `/api/search?q=${encodeURIComponent(q)}`
  );
  return { games: data.games };
}

export async function getGame(slug: string): Promise<GameDetail> {
  const { data } = await apiClient.get<{
    game: {
      id: string;
      slug: string;
      title: string;
      summary: string | null;
      coverUrl: string | null;
      releaseDate: string | null;
      avgRating: number | null;
      ratingCount: number;
      igdbId: number | null;
      steamAppId: number | null;
      ratingHistogram: Record<string, number> | null;
      genres: { genre: { id: string; name: string } }[];
      platforms: { platform: { id: string; name: string } }[];
      developers: { company: { name: string } }[];
      publishers: { company: { name: string } }[];
    };
    userLog: import("@/types/api").GameLogEntry | null;
  }>(`/api/games/${slug}`);

  const { game, userLog } = data;
  return {
    id: game.id,
    slug: game.slug,
    title: game.title,
    description: game.summary,
    coverUrl: game.coverUrl,
    releaseDate: game.releaseDate,
    avgRating: game.avgRating,
    ratingCount: game.ratingCount,
    igdbId: game.igdbId,
    steamAppId: game.steamAppId,
    ratingHistogram: game.ratingHistogram,
    genres: (game.genres ?? []).map((g) => ({ id: g.genre.id, name: g.genre.name })),
    platforms: (game.platforms ?? []).map((p) => ({ id: p.platform.id, name: p.platform.name })),
    developer: game.developers?.[0]?.company.name ?? null,
    publisher: game.publishers?.[0]?.company.name ?? null,
    userLog,
  };
}

export async function getTrendingGames(): Promise<{ items: GameSummary[] }> {
  const { data } = await apiClient.get<{ items: GameSummary[] }>(
    "/api/games?type=trending&limit=20"
  );
  return data;
}

export async function getAnticipatedGames(): Promise<{ items: GameSummary[] }> {
  const { data } = await apiClient.get<{ items: GameSummary[] }>(
    "/api/games?type=anticipated&limit=20"
  );
  return data;
}

export async function getGameReviews(
  slug: string,
  cursor?: string | null,
  sort: "recent" | "top" = "recent"
): Promise<PaginatedResponse<import("@/types/api").ReviewItem>> {
  const params = new URLSearchParams({ sort });
  if (cursor) params.set("cursor", cursor);
  const { data } = await apiClient.get(
    `/api/games/${slug}/reviews?${params}`
  );
  return data;
}
