import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { getOrSyncGame } from "@/server/igdb/sync";
import { getUserGameLog, getGameStats } from "@/server/queries/games";
import { prisma } from "@/lib/prisma";

// ============================================================
// GET /api/games/[slug]
// Returns full game data + the authenticated user's log state.
// Used by client components that need fresh data after mutations.
// ============================================================

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  // General rate limit
  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { slug } = await context.params;

  if (!slug || typeof slug !== "string") {
    return NextResponse.json({ error: "Invalid slug." }, { status: 400 });
  }

  try {
    // Get (or sync) the game
    const game = await getOrSyncGame(slug);

    if (!game) {
      return NextResponse.json({ error: "Game not found." }, { status: 404 });
    }

    // Load full relations from DB
    const gameWithRelations = await prisma.game.findUnique({
      where: { id: game.id },
      include: {
        genres: { include: { genre: true } },
        platforms: { include: { platform: true } },
        themes: { include: { theme: true } },
        developers: { include: { company: true } },
        publishers: { include: { company: true } },
        franchises: { include: { franchise: true } },
        collections: { include: { collection: true } },
      },
    });

    // Load community stats
    const stats = await getGameStats(game.id);

    // Optionally load the current user's log state
    const sessionUser = await getSessionUser(req);
    const userLog = sessionUser?.id
      ? await getUserGameLog(sessionUser.id, game.id)
      : null;

    return NextResponse.json(
      {
        game: gameWithRelations ?? game,
        stats,
        userLog,
      },
      {
        status: 200,
        headers: {
          // Short cache — game data changes infrequently but user log can change
          "Cache-Control": "private, max-age=0, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error(`[/api/games/${slug}] Error:`, error);
    return NextResponse.json(
      { error: "Failed to load game." },
      { status: 500 }
    );
  }
}
