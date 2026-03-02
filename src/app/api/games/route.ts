import { type NextRequest, NextResponse } from "next/server";
import { withRateLimit } from "@/lib/ratelimit";
import { getTrendingIgdbGames, getAnticipatedIgdbGames } from "@/lib/igdb";

// GET /api/games?type=trending|anticipated&limit=20
// Returns trending or upcoming games from IGDB. No auth required.
// Cached by Next.js fetch (revalidate: 3600 in underlying IGDB calls).
export async function GET(req: NextRequest) {
  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { searchParams } = req.nextUrl;
  const type = searchParams.get("type") === "anticipated" ? "anticipated" : "trending";
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "20", 10), 40);

  const games = type === "trending"
    ? await getTrendingIgdbGames(limit)
    : await getAnticipatedIgdbGames(limit);

  return NextResponse.json({ type, games }, {
    headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=300" },
  });
}
