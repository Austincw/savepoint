import type { Metadata } from "next";
import Link from "next/link";
import { TrendingUpIcon, ArrowLeftIcon } from "lucide-react";
import { GameCard } from "@/components/game/game-card";
import { getTrendingGames } from "@/server/queries/games";

export const metadata: Metadata = {
  title: "Trending on Savepoint — Savepoint",
  description: "The games the Savepoint community is playing right now.",
};

// Reads from our own database — render per request so new ratings show up
export const dynamic = "force-dynamic";

export default async function CommunityTrendingPage() {
  const games = await getTrendingGames(100);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      <Link
        href="/games"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6"
      >
        <ArrowLeftIcon className="size-4" />
        Back to games
      </Link>

      <h1 className="text-2xl font-bold flex items-center gap-2 mb-2">
        <TrendingUpIcon className="size-6 text-primary" />
        Trending on Savepoint
      </h1>
      <p className="text-muted-foreground text-sm mb-2">
        Ranked by players logging them in the last 30 days, followed by all-time favorites.
      </p>
      <Link
        href="/games/trending"
        className="inline-block text-sm text-primary hover:underline mb-8"
      >
        See what&apos;s trending across gaming →
      </Link>

      {games.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center">
          <p className="text-muted-foreground text-sm">
            No games yet — be the first to log one!
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap gap-5">
          {games.map((game) => (
            <GameCard key={game.id} game={game} size="md" />
          ))}
        </div>
      )}
    </div>
  );
}
