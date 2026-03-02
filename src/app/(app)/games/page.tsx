import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { GameCard } from "@/components/game/game-card";
import { GamesFilterBar } from "@/components/game/games-filter-bar";
import { GamesSearchBar } from "@/components/game/games-search-bar";
import { IGDB_GENRES, IGDB_PLATFORMS } from "@/lib/game-filters";
import { getTrendingGames, getRecentlyLoggedGames } from "@/server/queries/games";
import { getIgdbGamesByFilter, searchIgdbGames } from "@/lib/igdb";
import type { IgdbGame } from "@/lib/igdb";
import type { Game } from "@/lib/db";
import { syncIgdbSearchResults } from "@/server/igdb/sync";
import { auth } from "@/lib/auth";
import { GamepadIcon, TrendingUpIcon, ClockIcon, SearchIcon } from "lucide-react";

export const metadata: Metadata = {
  title: "Discover Games — Savepoint",
  description: "Discover, track, and review your favorite video games on Savepoint.",
};

// ---- IGDB card (no DB sync — display IGDB data directly) ----

function igdbCoverUrl(imageId: string) {
  return `https://images.igdb.com/igdb/image/upload/t_cover_big/${imageId}.jpg`;
}

function IgdbGameCard({ game }: { game: IgdbGame }) {
  const coverUrl = game.cover?.image_id ? igdbCoverUrl(game.cover.image_id) : null;
  const year = game.first_release_date
    ? new Date(game.first_release_date * 1000).getFullYear().toString()
    : null;

  return (
    <Link
      href={`/games/${game.slug}`}
      className="group flex flex-col gap-2"
      aria-label={`${game.name}${year ? ` (${year})` : ""}`}
    >
      <div
        className="relative overflow-hidden rounded-lg border border-border/40 bg-muted card-lift"
        style={{ width: 160, height: 213 }}
      >
        {coverUrl ? (
          <Image
            src={coverUrl}
            alt={`${game.name} cover`}
            fill
            sizes="160px"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
            unoptimized
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-muted">
            <GamepadIcon className="size-10 text-muted-foreground/40" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
        {game.rating && (
          <div className="absolute bottom-2 left-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <span className="inline-flex items-center gap-0.5 rounded-sm bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-yellow-400 backdrop-blur-sm">
              ★ {(game.rating / 20).toFixed(1)}
            </span>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-0.5" style={{ width: 160 }}>
        <p className="text-sm font-medium leading-tight text-foreground line-clamp-2 group-hover:text-primary transition-colors">
          {game.name}
        </p>
        {year && <p className="text-xs text-muted-foreground">{year}</p>}
      </div>
    </Link>
  );
}

// ---- Page ----

interface GamesPageProps {
  searchParams: Promise<{ genre?: string | string[]; platform?: string | string[]; q?: string }>;
}

export default async function GamesPage({ searchParams }: GamesPageProps) {
  const { genre: genreParam, platform: platformParam, q: qParam } = await searchParams;

  const toIds = (p: string | string[] | undefined) =>
    Array.isArray(p) ? p.map(Number) : p ? [Number(p)] : [];

  const genreIds    = toIds(genreParam);
  const platformIds = toIds(platformParam);
  const q           = (Array.isArray(qParam) ? qParam[0] : qParam)?.trim() ?? "";
  const hasSearch   = q.length >= 2;
  const hasFilters  = !hasSearch && (genreIds.length > 0 || platformIds.length > 0);

  const [session, trendingGames, recentGames, filteredGames, searchGames] = await Promise.all([
    auth(),
    hasSearch || hasFilters ? Promise.resolve([]) : getTrendingGames(20),
    hasSearch || hasFilters ? Promise.resolve([]) : getRecentlyLoggedGames(20),
    hasFilters
      ? getIgdbGamesByFilter({ genreIds, platformIds, limit: 40 }).catch(() => [] as IgdbGame[])
      : Promise.resolve([] as IgdbGame[]),
    hasSearch
      ? searchIgdbGames(q, 40).then(syncIgdbSearchResults).catch(() => [] as Game[])
      : Promise.resolve([] as Game[]),
  ]);

  const isLoggedIn = !!session?.user?.id;

  // Labels for filtered header (only relevant when filters active, not search)
  const genreLabels    = genreIds.map((id) => IGDB_GENRES.find((g) => g.id === id)?.name).filter(Boolean);
  const platformLabels = platformIds.map((id) => IGDB_PLATFORMS.find((p) => p.id === id)?.name).filter(Boolean);
  const filterLabel    = [...genreLabels, ...platformLabels].join(" · ");

  return (
    <div>
      {/* ---- Hero banner (logged-out only, shown when no filters or search) ---- */}
      {!isLoggedIn && !hasFilters && !hasSearch && (
        <section className="relative overflow-hidden border-b border-border bg-card">
          <div className="hero-gradient absolute inset-0 opacity-60" />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 mb-4">
                <GamepadIcon className="size-7 text-primary" />
                <span className="text-xl font-bold text-primary tracking-tight">Savepoint</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold text-foreground leading-tight mb-4">
                Track every game you play.
                <br />
                Share what you love.
              </h1>
              <p className="text-muted-foreground text-lg leading-relaxed mb-8">
                Savepoint is the social platform for gamers. Log your library, write reviews,
                rate games, and follow friends — across every platform.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors shadow-lg"
                >
                  Get started — it&apos;s free
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-lg border border-border px-6 py-3 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                >
                  Sign in
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ---- Main content ---- */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-10">

        {/* Search bar */}
        <Suspense fallback={<div className="h-14 rounded-xl border border-border bg-card" />}>
          <GamesSearchBar />
        </Suspense>

        {/* Filter bar */}
        <Suspense fallback={<div className="h-16" />}>
          <GamesFilterBar />
        </Suspense>

        {/* ---- Search results ---- */}
        {hasSearch && (
          <section>
            <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
              <SearchIcon className="size-5 text-primary" />
              Results for &ldquo;{q}&rdquo;
              <span className="ml-1 text-sm font-normal text-muted-foreground">
                ({searchGames.length} game{searchGames.length !== 1 ? "s" : ""})
              </span>
            </h2>

            {searchGames.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-12 text-center">
                <p className="text-muted-foreground text-sm">
                  No games found for &ldquo;{q}&rdquo;. Try a different search term.
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap gap-5">
                {searchGames.map((game) => (
                  <GameCard key={game.id} game={game} size="md" />
                ))}
              </div>
            )}
          </section>
        )}

        {/* ---- Filtered results ---- */}
        {hasFilters && (
          <section>
            <h2 className="text-xl font-semibold mb-6">
              {filterLabel ? `${filterLabel} games` : "Filtered games"}
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                ({filteredGames.length} results)
              </span>
            </h2>

            {filteredGames.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-12 text-center">
                <p className="text-muted-foreground text-sm">
                  No games found for this filter combination.
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap gap-5">
                {filteredGames.map((game) => (
                  <IgdbGameCard key={game.id} game={game} />
                ))}
              </div>
            )}
          </section>
        )}

        {/* ---- Default: Trending + Recently logged ---- */}
        {!hasFilters && !hasSearch && (
          <>
            <section>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold flex items-center gap-2">
                  <TrendingUpIcon className="size-5 text-primary" />
                  Trending games
                </h2>
                <Link
                  href="/games/trending"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  View all →
                </Link>
              </div>

              {trendingGames.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-12 text-center">
                  <p className="text-muted-foreground text-sm">
                    No games yet — be the first to log one!
                  </p>
                </div>
              ) : (
                <div className="flex flex-wrap gap-5">
                  {trendingGames.slice(0, 20).map((game) => (
                    <GameCard
                      key={game.id}
                      game={{ ...game, ratingCount: game.ratingCount }}
                      size="md"
                    />
                  ))}
                </div>
              )}
            </section>

            {recentGames.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-semibold flex items-center gap-2">
                    <ClockIcon className="size-5 text-muted-foreground" />
                    Recently logged
                  </h2>
                </div>
                <div className="flex flex-wrap gap-5">
                  {recentGames.slice(0, 20).map((game) => (
                    <GameCard key={game.id} game={game} size="md" />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
