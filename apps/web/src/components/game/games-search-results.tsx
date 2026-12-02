"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { SearchIcon, Loader2Icon, GamepadIcon } from "lucide-react";
import { StarRatingDisplay } from "@/components/rating/star-rating-display";

interface SearchGame {
  id: string;
  slug: string;
  title: string;
  coverUrl: string | null;
  releaseDate: string | null;
  avgRating: number | null;
  ratingCount: number;
}

function releaseYear(date: string | null) {
  if (!date) return null;
  return new Date(date).getFullYear();
}

function GameResultCard({ game }: { game: SearchGame }) {
  const year = releaseYear(game.releaseDate);
  return (
    <Link
      href={`/games/${game.slug}`}
      className="group flex flex-col gap-2"
      aria-label={`${game.title}${year ? ` (${year})` : ""}`}
    >
      <div
        className="relative overflow-hidden rounded-lg border border-border/40 bg-muted card-lift"
        style={{ width: 160, height: 213 }}
      >
        {game.coverUrl ? (
          <Image
            src={game.coverUrl}
            alt={`${game.title} cover`}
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
        {game.avgRating !== null && game.avgRating > 0 && (
          <div className="absolute bottom-2 left-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <span className="inline-flex items-center gap-0.5 rounded-sm bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-yellow-400 backdrop-blur-sm">
              ★ {game.avgRating.toFixed(1)}
            </span>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-0.5" style={{ width: 160 }}>
        <p className="text-sm font-medium leading-tight text-foreground line-clamp-2 group-hover:text-primary transition-colors">
          {game.title}
        </p>
        <div className="flex items-center gap-1.5">
          {year && <p className="text-xs text-muted-foreground">{year}</p>}
          {game.avgRating !== null && game.avgRating > 0 && (
            <StarRatingDisplay rating={game.avgRating} size="sm" />
          )}
        </div>
      </div>
    </Link>
  );
}

interface Props {
  query: string;
}

export function GamesSearchResults({ query }: Props) {
  // Results are tagged with the query they belong to, so loading state is
  // derived rather than reset inside the effect.
  const [result, setResult] = useState<{ query: string; games: SearchGame[] } | null>(null);

  const isSearchable = query.length >= 2;
  const isLoading = isSearchable && result?.query !== query;
  const games = isSearchable && result?.query === query ? result.games : [];

  useEffect(() => {
    if (!isSearchable) return;

    let cancelled = false;
    fetch(`/api/search?q=${encodeURIComponent(query)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`Search failed: ${res.status}`))))
      .then((data: { games?: SearchGame[] }) => {
        if (!cancelled) setResult({ query, games: data.games ?? [] });
      })
      .catch(() => {
        if (!cancelled) setResult({ query, games: [] });
      });

    return () => {
      cancelled = true;
    };
  }, [query, isSearchable]);

  return (
    <section>
      <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
        <SearchIcon className="size-5 text-primary" />
        Results for &ldquo;{query}&rdquo;
        {!isLoading && (
          <span className="ml-1 text-sm font-normal text-muted-foreground">
            ({games.length} game{games.length !== 1 ? "s" : ""})
          </span>
        )}
      </h2>

      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
        </div>
      ) : games.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center">
          <p className="text-muted-foreground text-sm">
            No games found for &ldquo;{query}&rdquo;. Try a different search term.
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap gap-5">
          {games.map((game) => (
            <GameResultCard key={game.id} game={game} />
          ))}
        </div>
      )}
    </section>
  );
}
