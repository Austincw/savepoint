import { unstable_rethrow } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getIgdbGameBySlug, searchIgdbGames } from "@/lib/igdb";
import type { IgdbGame } from "@/lib/igdb";
import type { Game, Prisma } from "@/lib/db";
import { normalizeIgdbGame, extractIgdbRelations } from "./normalize";

// ============================================================
// Game Cache Strategy
// ============================================================
// 1. Check local DB — return immediately if fresh (< 7 days old)
// 2. If stale or missing: fetch from IGDB → upsert → return
// 3. If IGDB is unavailable: serve the stale copy when we have one
//
// "getOrSyncGame" is the primary entry point for all game data access.
// It's called from: game detail pages, log creation, search upserts.
// ============================================================

const STALE_THRESHOLD_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function isStale(fetchedAt: Date): boolean {
  return Date.now() - fetchedAt.getTime() > STALE_THRESHOLD_MS;
}

// ---- Main public API ----

// Get a game by slug — sync from IGDB if missing or stale
export async function getOrSyncGame(slug: string): Promise<Game | null> {
  // 1. Check local cache
  const cached = await prisma.game.findUnique({
    where: { slug },
  });

  if (cached && !isStale(cached.igdbFetchedAt)) {
    return cached;
  }

  // 2. Fetch from IGDB. A stale copy beats an error page, so only let IGDB
  //    failures (outage, bad credentials) surface when nothing is cached.
  let igdbGame: IgdbGame | null;
  try {
    igdbGame = await getIgdbGameBySlug(slug);
  } catch (err) {
    unstable_rethrow(err);
    if (!cached) throw err;
    console.error(`[igdb] refresh failed for "${slug}"; serving stale copy:`, err);
    return cached;
  }

  if (!igdbGame) {
    // Game not in IGDB — return cached data even if stale rather than 404
    return cached ?? null;
  }

  // 3. Upsert into local DB
  return upsertIgdbGame(igdbGame);
}

// Sync multiple games from IGDB search results
// Returns an array of local Game records (creates/updates as needed).
// Uses a single batch DB lookup + parallel upserts to avoid N sequential round-trips.
export async function syncIgdbSearchResults(
  igdbGames: IgdbGame[]
): Promise<Game[]> {
  if (igdbGames.length === 0) return [];

  // 1. Batch-check local cache in a single round-trip
  const igdbIds = igdbGames.map((g) => g.id);
  const cachedGames = await prisma.game.findMany({
    where: { igdbId: { in: igdbIds } },
  });
  const cachedMap = new Map(cachedGames.map((g) => [g.igdbId!, g]));

  // 2. Separate fresh (no sync needed) from stale/missing
  const toSync: IgdbGame[] = [];
  for (const igdbGame of igdbGames) {
    const cached = cachedMap.get(igdbGame.id);
    if (!cached || isStale(cached.igdbFetchedAt)) {
      toSync.push(igdbGame);
    }
  }

  // 3. Concurrency-limited upserts — cap at 5 parallel transactions so we
  //    don't exhaust PgBouncer's connection pool when syncing large result sets.
  const CONCURRENCY = 5;
  const syncedResults: (Game | null)[] = [];
  for (let i = 0; i < toSync.length; i += CONCURRENCY) {
    const chunk = toSync.slice(i, i + CONCURRENCY);
    const chunkResults = await Promise.all(chunk.map((g) => upsertIgdbGame(g)));
    syncedResults.push(...chunkResults);
  }
  const syncedMap = new Map(
    syncedResults
      .filter((g): g is Game => g !== null)
      .map((g) => [g.igdbId!, g])
  );

  // 4. Return in original IGDB result order
  return igdbGames
    .map((g) => {
      const cached = cachedMap.get(g.id);
      if (cached && !isStale(cached.igdbFetchedAt)) return cached;
      return syncedMap.get(g.id) ?? null;
    })
    .filter((g): g is Game => g !== null);
}

// ---- Internal upsert logic ----

// Upsert a full IGDB game response into the local DB
// Handles all relations: genres, platforms, companies, themes, etc.
export async function upsertIgdbGame(igdbGame: IgdbGame): Promise<Game | null> {
  try {
    const gameData = normalizeIgdbGame(igdbGame);
    const relations = extractIgdbRelations(igdbGame);

    // Use a transaction to ensure consistency across the game and all its relations
    return await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      // 1. Upsert the core game record
      const game = await tx.game.upsert({
        where: { igdbId: igdbGame.id },
        create: { ...gameData, igdbId: igdbGame.id },
        update: { ...gameData },
      });

      // 2. Upsert and link genres
      if (relations.genres.length > 0) {
        await Promise.all(
          relations.genres.map((g) =>
            tx.genre.upsert({
              where: { id: g.id },
              create: g,
              update: { name: g.name, slug: g.slug },
            })
          )
        );

        // Clear and re-link (handles removed genres on data refresh)
        await tx.gameGenre.deleteMany({ where: { gameId: game.id } });
        await tx.gameGenre.createMany({
          data: relations.genres.map((g) => ({
            gameId: game.id,
            genreId: g.id,
          })),
          skipDuplicates: true,
        });
      }

      // 3. Upsert and link platforms
      if (relations.platforms.length > 0) {
        await Promise.all(
          relations.platforms.map((p) =>
            tx.platform.upsert({
              where: { id: p.id },
              create: {
                id: p.id,
                name: p.name,
                slug: p.slug,
                abbreviation: p.abbreviation ?? null,
              },
              update: {
                name: p.name,
                slug: p.slug,
                abbreviation: p.abbreviation ?? null,
              },
            })
          )
        );

        await tx.gamePlatform.deleteMany({ where: { gameId: game.id } });
        await tx.gamePlatform.createMany({
          data: relations.platforms.map((p) => ({
            gameId: game.id,
            platformId: p.id,
          })),
          skipDuplicates: true,
        });
      }

      // 4. Upsert and link themes
      if (relations.themes.length > 0) {
        await Promise.all(
          relations.themes.map((t) =>
            tx.theme.upsert({
              where: { id: t.id },
              create: t,
              update: { name: t.name, slug: t.slug },
            })
          )
        );

        await tx.gameTheme.deleteMany({ where: { gameId: game.id } });
        await tx.gameTheme.createMany({
          data: relations.themes.map((t) => ({
            gameId: game.id,
            themeId: t.id,
          })),
          skipDuplicates: true,
        });
      }

      // 5. Upsert and link game modes
      if (relations.gameModes.length > 0) {
        await Promise.all(
          relations.gameModes.map((m) =>
            tx.gameModeOption.upsert({
              where: { id: m.id },
              create: m,
              update: { name: m.name, slug: m.slug },
            })
          )
        );

        await tx.gameModeEntry.deleteMany({ where: { gameId: game.id } });
        await tx.gameModeEntry.createMany({
          data: relations.gameModes.map((m) => ({
            gameId: game.id,
            gameModeId: m.id,
          })),
          skipDuplicates: true,
        });
      }

      // 6. Upsert companies and link as developers/publishers
      const allCompanies = [
        ...relations.developers,
        ...relations.publishers,
      ].filter(
        (c, i, arr) => arr.findIndex((x) => x.id === c.id) === i
      );

      if (allCompanies.length > 0) {
        await Promise.all(
          allCompanies.map((c) =>
            tx.company.upsert({
              where: { id: c.id },
              create: { id: c.id, name: c.name, slug: c.slug },
              update: { name: c.name, slug: c.slug },
            })
          )
        );

        await tx.gameDeveloper.deleteMany({ where: { gameId: game.id } });
        if (relations.developers.length > 0) {
          await tx.gameDeveloper.createMany({
            data: relations.developers.map((c) => ({
              gameId: game.id,
              companyId: c.id,
            })),
            skipDuplicates: true,
          });
        }

        await tx.gamePublisher.deleteMany({ where: { gameId: game.id } });
        if (relations.publishers.length > 0) {
          await tx.gamePublisher.createMany({
            data: relations.publishers.map((c) => ({
              gameId: game.id,
              companyId: c.id,
            })),
            skipDuplicates: true,
          });
        }
      }

      // 7. Upsert and link franchises
      if (relations.franchises.length > 0) {
        await Promise.all(
          relations.franchises.map((f) =>
            tx.franchise.upsert({
              where: { id: f.id },
              create: f,
              update: { name: f.name, slug: f.slug },
            })
          )
        );

        await tx.gameFranchise.deleteMany({ where: { gameId: game.id } });
        await tx.gameFranchise.createMany({
          data: relations.franchises.map((f) => ({
            gameId: game.id,
            franchiseId: f.id,
          })),
          skipDuplicates: true,
        });
      }

      // 8. Upsert and link IGDB collections
      if (relations.collections.length > 0) {
        await Promise.all(
          relations.collections.map((c) =>
            tx.igdbCollection.upsert({
              where: { id: c.id },
              create: c,
              update: { name: c.name, slug: c.slug },
            })
          )
        );

        await tx.gameCollection.deleteMany({ where: { gameId: game.id } });
        await tx.gameCollection.createMany({
          data: relations.collections.map((c) => ({
            gameId: game.id,
            collectionId: c.id,
          })),
          skipDuplicates: true,
        });
      }

      return game;
    });
  } catch (error) {
    console.error(`Failed to upsert IGDB game ${igdbGame.id}:`, error);
    return null;
  }
}

// ---- Rating denormalization ----

// Called after every rating change to update the denormalized avgRating and histogram.
// This keeps game pages fast — no aggregation query needed at render time.
export async function updateGameRatingStats(gameId: string): Promise<void> {
  // Get all non-null ratings for this game
  const logs = await prisma.gameLog.findMany({
    where: { gameId, rating: { not: null }, isPrivate: false },
    select: { rating: true },
  });

  const ratings = logs.map((l: { rating: number | null }) => l.rating!);

  if (ratings.length === 0) {
    await prisma.game.update({
      where: { id: gameId },
      data: { avgRating: null, ratingCount: 0, ratingHistogram: {} },
    });
    return;
  }

  const avg = ratings.reduce((sum: number, r: number) => sum + r, 0) / ratings.length;

  // Build histogram: { "0.5": count, "1.0": count, ... "5.0": count }
  const histogram: Record<string, number> = {};
  const steps = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0];
  for (const step of steps) {
    histogram[step.toFixed(1)] = ratings.filter((r: number) => r === step).length;
  }

  await prisma.game.update({
    where: { id: gameId },
    data: {
      avgRating: Math.round(avg * 100) / 100, // Round to 2 decimal places
      ratingCount: ratings.length,
      ratingHistogram: histogram,
    },
  });
}

// For use right after a log or review is saved, so the new average shows at once.
// A failure here is logged rather than thrown: the user's save already succeeded.
export async function refreshGameRatingStats(gameId: string): Promise<void> {
  try {
    await updateGameRatingStats(gameId);
  } catch (err) {
    console.error(`[Ratings] Failed to update stats for game ${gameId}:`, err);
  }
}

// ---- Search helpers ----

// Multi-source game search: IGDB first → local DB text fallback
export async function searchGames(query: string, limit = 10) {
  // 1. Search IGDB (primary)
  const igdbResults = await searchIgdbGames(query, limit);

  // 2. Sync results into local DB (creates/updates game records)
  const synced = await syncIgdbSearchResults(igdbResults);

  // 3. If IGDB returned nothing, search local DB as fallback
  if (synced.length === 0) {
    return prisma.game.findMany({
      where: {
        title: { contains: query, mode: "insensitive" },
      },
      orderBy: { ratingCount: "desc" },
      take: limit,
      include: {
        genres: { include: { genre: true } },
        platforms: { include: { platform: true } },
      },
    });
  }

  // 4. Return full game records from local DB (with relations)
  const gameIds = synced.map((g) => g.id);
  return prisma.game.findMany({
    where: { id: { in: gameIds } },
    include: {
      genres: { include: { genre: true } },
      platforms: { include: { platform: true } },
    },
  });
}
