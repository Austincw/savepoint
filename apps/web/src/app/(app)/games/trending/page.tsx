import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { TrendingUpIcon, CalendarIcon, ArrowLeftIcon, GamepadIcon } from "lucide-react";
import { getTrendingIgdbGames, getAnticipatedIgdbGames } from "@/lib/igdb";
import type { IgdbGame } from "@/lib/igdb";
import { ScrollToHash } from "@/components/scroll-to-hash";

export const metadata: Metadata = {
  title: "Trending Games — Savepoint",
  description: "The most hyped and hottest games right now, plus upcoming releases.",
};

// Cache for 1 hour — IGDB trending data doesn't change minute-to-minute
export const revalidate = 3600;

// ---- Helpers ----

function igdbCoverUrl(imageId: string, size: "cover_big" | "cover_small" = "cover_big") {
  return `https://images.igdb.com/igdb/image/upload/t_${size}/${imageId}.jpg`;
}

function releaseYear(timestamp?: number): string | null {
  if (!timestamp) return null;
  return new Date(timestamp * 1000).getFullYear().toString();
}

function releaseDate(timestamp?: number): string | null {
  if (!timestamp) return null;
  return new Date(timestamp * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ---- Game card using IGDB data directly (no DB sync needed) ----
// Linking to /games/[slug] — game detail page handles the lazy sync on demand.

function IgdbGameCard({ game, badge }: { game: IgdbGame; badge?: string }) {
  const coverUrl = game.cover?.image_id ? igdbCoverUrl(game.cover.image_id) : null;
  const year = releaseYear(game.first_release_date);

  return (
    <Link
      href={`/games/${game.slug}`}
      className="group flex flex-col gap-2"
      aria-label={`${game.name}${year ? ` (${year})` : ""}`}
    >
      {/* Cover */}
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

        {/* Hover overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />

        {/* Community rating badge on hover */}
        {game.rating && (
          <div className="absolute bottom-2 left-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <span className="inline-flex items-center gap-0.5 rounded-sm bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-yellow-400 backdrop-blur-sm">
              ★ {(game.rating / 20).toFixed(1)}
            </span>
          </div>
        )}
      </div>

      {/* Metadata */}
      <div className="flex flex-col gap-0.5" style={{ width: 160 }}>
        <p className="text-sm font-medium leading-tight text-foreground line-clamp-2 group-hover:text-primary transition-colors">
          {game.name}
        </p>
        <p className="text-xs text-muted-foreground">
          {badge ?? year ?? "TBA"}
        </p>
      </div>
    </Link>
  );
}

// ---- Page ----

export default async function TrendingPage() {
  // Fetch both lists from IGDB in parallel — no DB sync needed here.
  // The 1-hour ISR cache means IGDB is only hit once per hour per region.
  const [trendingGames, anticipatedGames] = await Promise.all([
    getTrendingIgdbGames(40).catch(() => [] as IgdbGame[]),
    getAnticipatedIgdbGames(20).catch(() => [] as IgdbGame[]),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      <ScrollToHash />
      {/* Back link */}
      <Link
        href="/games"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6"
      >
        <ArrowLeftIcon className="size-4" />
        Back to games
      </Link>

      {/* Trending now */}
      {trendingGames.length > 0 && (
        <section id="trending" className="mb-14 scroll-mt-20">
          <h1 className="text-2xl font-bold flex items-center gap-2 mb-2">
            <TrendingUpIcon className="size-6 text-primary" />
            Trending across gaming
          </h1>
          <p className="text-muted-foreground text-sm mb-2">
            The hottest games across the wider gaming world, based on recent releases and hype.
          </p>
          <Link
            href="/games/trending/community"
            className="inline-block text-sm text-primary hover:underline mb-8"
          >
            See what&apos;s trending on Savepoint →
          </Link>

          <div className="flex flex-wrap gap-5">
            {trendingGames.map((game) => (
              <IgdbGameCard key={game.id} game={game} />
            ))}
          </div>
        </section>
      )}

      {/* Coming soon */}
      {anticipatedGames.length > 0 && (
        <section id="coming-soon" className="scroll-mt-20">
          <h2 className="text-2xl font-bold flex items-center gap-2 mb-2">
            <CalendarIcon className="size-6 text-primary" />
            Coming soon
          </h2>
          <p className="text-muted-foreground text-sm mb-8">
            Most anticipated upcoming releases from the gaming community.
          </p>

          <div className="flex flex-wrap gap-5">
            {anticipatedGames.map((game) => (
              <IgdbGameCard
                key={game.id}
                game={game}
                badge={releaseDate(game.first_release_date) ?? "TBA"}
              />
            ))}
          </div>
        </section>
      )}

      {trendingGames.length === 0 && anticipatedGames.length === 0 && (
        <div className="flex flex-col items-center gap-4 py-24 text-center">
          <TrendingUpIcon className="size-12 text-muted-foreground/20" />
          <p className="text-muted-foreground text-sm">
            Trending data is unavailable right now. Check back soon!
          </p>
        </div>
      )}
    </div>
  );
}
