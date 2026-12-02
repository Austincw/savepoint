import { type NextRequest, NextResponse } from "next/server";
import { withRateLimit } from "@/lib/ratelimit";
import { getTrendingIgdbGames, getAnticipatedIgdbGames, type IgdbGame } from "@/lib/igdb";
import { igdbCoverUrl } from "@/lib/igdb-image";
import { parsePageSize } from "@/lib/pagination";

function toGameSummary(g: IgdbGame) {
  const coverUrl = igdbCoverUrl(g.cover?.image_id);
  return {
    id: String(g.id),
    slug: g.slug,
    title: g.name,
    coverUrl,
    releaseDate: g.first_release_date
      ? new Date(g.first_release_date * 1000).toISOString()
      : null,
    avgRating: g.rating != null ? Math.round(g.rating) / 20 : null, // 0-100 → 0-5
    ratingCount: g.rating_count ?? 0,
  };
}

// GET /api/games?type=trending|anticipated&limit=20
// Returns trending or upcoming games from IGDB in GameSummary format.
// No auth required. Cached by Next.js fetch.
export async function GET(req: NextRequest) {
  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { searchParams } = req.nextUrl;
  const type = searchParams.get("type") === "anticipated" ? "anticipated" : "trending";
  const limit = Math.min(parsePageSize(searchParams.get("limit"), 20), 40);

  const raw = type === "trending"
    ? await getTrendingIgdbGames(limit)
    : await getAnticipatedIgdbGames(limit);

  const items = raw.map(toGameSummary);

  return NextResponse.json({ type, items }, {
    headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=300" },
  });
}
