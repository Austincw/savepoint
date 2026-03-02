import { type NextRequest, NextResponse } from "next/server";
import { withRateLimit } from "@/lib/ratelimit";
import { searchIgdbGames } from "@/lib/igdb";
import { syncIgdbSearchResults } from "@/server/igdb/sync";
import { prisma } from "@/lib/prisma";

// ---- Fuzzy game type from pg_trgm raw query ----
type FuzzyGame = {
  id: string;
  slug: string;
  title: string;
  coverUrl: string | null;
  releaseDate: Date | null;
  avgRating: number | null;
  ratingCount: number;
  summary: string | null;
};

// ============================================================
// GET /api/search?q=<query>
// Multi-entity search: games (IGDB) + users + lists in parallel.
// ============================================================

export async function GET(req: NextRequest) {
  const limited = await withRateLimit(req, "igdbSearch");
  if (limited) return limited;

  const query = req.nextUrl.searchParams.get("q")?.trim();

  if (!query || query.length < 2) {
    return NextResponse.json({ error: "Query must be at least 2 characters." }, { status: 400 });
  }
  if (query.length > 100) {
    return NextResponse.json({ error: "Query is too long." }, { status: 400 });
  }

  try {
    const [igdbResults, users, lists] = await Promise.all([
      // Games via IGDB
      searchIgdbGames(query, 20).catch(() => []),

      // Users: match username or displayName (case-insensitive)
      prisma.user.findMany({
        where: {
          OR: [
            { username:    { contains: query, mode: "insensitive" } },
            { displayName: { contains: query, mode: "insensitive" } },
            { name:        { contains: query, mode: "insensitive" } },
          ],
        },
        select: {
          id: true,
          username: true,
          displayName: true,
          name: true,
          avatarUrl: true,
          image: true,
          bio: true,
          _count: { select: { gameLogs: true } },
        },
        take: 8,
      }),

      // Lists: public lists matching title
      prisma.gameList.findMany({
        where: {
          title: { contains: query, mode: "insensitive" },
          isPublic: true,
        },
        select: {
          id: true,
          title: true,
          description: true,
          _count: { select: { entries: true, likes: true } },
          user: {
            select: { username: true, displayName: true, name: true },
          },
          entries: {
            take: 4,
            orderBy: { position: "asc" },
            select: {
              game: { select: { coverUrl: true } },
            },
          },
        },
        take: 6,
      }),
    ]);

    // Sync IGDB games to local DB (concurrency-limited inside)
    const syncedGames = await syncIgdbSearchResults(igdbResults);

    const toGameResult = (g: {
      id: string; slug: string; title: string; coverUrl: string | null;
      releaseDate: Date | null; avgRating: number | null; ratingCount: number;
      summary: string | null;
    }) => ({
      id: g.id, slug: g.slug, title: g.title, coverUrl: g.coverUrl,
      releaseDate: g.releaseDate, avgRating: g.avgRating,
      ratingCount: g.ratingCount, summary: g.summary,
    });

    const games = syncedGames.map(toGameResult);

    // ── Fuzzy fallback via pg_trgm ────────────────────────────────────────────
    // When IGDB returns few results (typo-heavy queries like "Eldin Ring"),
    // supplement with similarity() matches from the local game DB.
    // Silently skipped if pg_trgm extension is unavailable.
    if (games.length < 3) {
      try {
        const syncedIds = new Set(games.map((g) => g.id));
        const fuzzyRows = await prisma.$queryRaw<FuzzyGame[]>`
          SELECT id, slug, title, "coverUrl", "releaseDate", "avgRating", "ratingCount", summary
          FROM "Game"
          WHERE similarity(title, ${query}) > 0.25
          ORDER BY similarity(title, ${query}) DESC
          LIMIT 8
        `;
        const fuzzyExtras = fuzzyRows
          .filter((r) => !syncedIds.has(r.id))
          .map(toGameResult);
        games.push(...fuzzyExtras);
      } catch {
        // pg_trgm not available or query failed — carry on without fuzzy results
      }
    }
    // ─────────────────────────────────────────────────────────────────────────

    type UserRow = (typeof users)[number];
    type ListRow = (typeof lists)[number];
    type EntryRow = ListRow["entries"][number];

    const normalizedUsers = users.map((u: UserRow) => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName ?? u.name,
      avatarUrl: u.avatarUrl ?? u.image,
      bio: u.bio,
      gamesLogged: u._count.gameLogs,
    }));

    const normalizedLists = lists.map((l: ListRow) => ({
      id: l.id,
      title: l.title,
      description: l.description,
      gameCount: l._count.entries,
      likeCount: l._count.likes,
      user: { username: l.user.username, displayName: l.user.displayName ?? l.user.name },
      coverUrls: l.entries.map((e: EntryRow) => e.game.coverUrl).filter(Boolean) as string[],
    }));

    return NextResponse.json(
      { games, users: normalizedUsers, lists: normalizedLists },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("[/api/search] Error:", error);
    return NextResponse.json({ error: "Search failed. Please try again." }, { status: 500 });
  }
}
