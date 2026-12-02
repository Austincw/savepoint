import { type NextRequest, NextResponse } from "next/server";
import { withRateLimit } from "@/lib/ratelimit";
import { searchIgdbGames } from "@/lib/igdb";
import { syncIgdbSearchResults } from "@/server/igdb/sync";
import { parsePageSize } from "@/lib/pagination";

// ============================================================
// GET /api/igdb/search?q=<query>
// Internal IGDB search proxy — used by the client-side search UI.
// Rate limited per IP (igdbSearch limiter: 10 req/min).
// Results are upserted into the local DB so subsequent renders
// can be served from Postgres instead of hitting IGDB again.
// ============================================================

export async function GET(req: NextRequest) {
  // Rate limit check
  const limited = await withRateLimit(req, "igdbSearch");
  if (limited) return limited;

  const query = req.nextUrl.searchParams.get("q")?.trim();

  if (!query || query.length < 2) {
    return NextResponse.json(
      { error: "Query must be at least 2 characters." },
      { status: 400 }
    );
  }

  if (query.length > 100) {
    return NextResponse.json(
      { error: "Query is too long." },
      { status: 400 }
    );
  }

  const limit = Math.min(parsePageSize(req.nextUrl.searchParams.get("limit"), 10), 20); // hard cap to prevent abuse

  try {
    // 1. Fetch from IGDB
    const igdbResults = await searchIgdbGames(query, limit);

    // 2. Sync results into local DB (creates/updates game records)
    // This is intentionally fire-and-checked — we return the synced local records
    const synced = await syncIgdbSearchResults(igdbResults);

    // 3. Return normalized game data (safe subset — no internal IDs)
    const normalized = synced.map((game) => ({
      id: game.id,
      slug: game.slug,
      title: game.title,
      coverUrl: game.coverUrl,
      releaseDate: game.releaseDate,
      avgRating: game.avgRating,
      ratingCount: game.ratingCount,
      igdbRating: game.igdbRating,
      summary: game.summary,
    }));

    return NextResponse.json(
      { results: normalized, total: normalized.length },
      {
        status: 200,
        headers: {
          // Cache search results for 5 minutes in the CDN
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=60",
        },
      }
    );
  } catch (error) {
    console.error("[/api/igdb/search] Error:", error);

    return NextResponse.json(
      { error: "Search failed. Please try again." },
      { status: 500 }
    );
  }
}
