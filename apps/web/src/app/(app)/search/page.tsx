"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { SearchIcon, GamepadIcon, Loader2Icon, XIcon, UserIcon, ListIcon } from "lucide-react";
import { StarRatingDisplay } from "@/components/rating/star-rating-display";

// ---- Types ----

interface GameResult {
  id: string;
  slug: string;
  title: string;
  coverUrl: string | null;
  releaseDate: string | null;
  avgRating: number | null;
  ratingCount: number;
  summary: string | null;
}

interface UserResult {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  gamesLogged: number;
}

interface ListResult {
  id: string;
  title: string;
  description: string | null;
  gameCount: number;
  likeCount: number;
  user: { username: string | null; displayName: string | null };
  coverUrls: string[];
}

interface SearchResults {
  games: GameResult[];
  users: UserResult[];
  lists: ListResult[];
}

type Tab = "games" | "users" | "lists";

// ---- Helpers ----

function releaseYear(date: string | null) {
  if (!date) return null;
  return new Date(date).getFullYear();
}

// ---- Result item components ----

function GameRow({ game }: { game: GameResult }) {
  return (
    <Link
      href={`/games/${game.slug}`}
      className="flex items-center gap-3 w-full px-4 py-3 hover:bg-accent transition-colors group"
    >
      <div className="relative size-12 shrink-0 overflow-hidden rounded-md border border-border/50 bg-muted">
        {game.coverUrl ? (
          <Image src={game.coverUrl} alt={game.title} fill sizes="48px" className="object-cover" unoptimized />
        ) : (
          <div className="flex size-full items-center justify-center">
            <GamepadIcon className="size-5 text-muted-foreground/40" />
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate group-hover:text-primary transition-colors">
          {game.title}
        </p>
        <div className="flex items-center gap-2 mt-0.5">
          {releaseYear(game.releaseDate) && (
            <span className="text-xs text-muted-foreground">{releaseYear(game.releaseDate)}</span>
          )}
          {game.avgRating !== null && game.avgRating > 0 && (
            <StarRatingDisplay rating={game.avgRating} size="sm" showText />
          )}
          {game.ratingCount > 0 && (
            <span className="text-xs text-muted-foreground">{game.ratingCount.toLocaleString()} ratings</span>
          )}
        </div>
      </div>
    </Link>
  );
}

function UserRow({ user }: { user: UserResult }) {
  const displayName = user.displayName ?? user.username ?? "User";
  const avatarSrc = user.avatarUrl ?? null;

  return (
    <Link
      href={user.username ? `/users/${user.username}` : "#"}
      className="flex items-center gap-3 w-full px-4 py-3 hover:bg-accent transition-colors group"
    >
      <div className="relative size-10 shrink-0 overflow-hidden rounded-full bg-muted border border-border/50">
        {avatarSrc ? (
          <Image src={avatarSrc} alt={displayName} fill sizes="40px" className="object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center">
            <UserIcon className="size-4 text-muted-foreground/40" />
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate group-hover:text-primary transition-colors">
          {displayName}
        </p>
        <p className="text-xs text-muted-foreground truncate">
          {user.username ? `@${user.username}` : ""}
          {user.gamesLogged > 0 ? ` · ${user.gamesLogged} games logged` : ""}
        </p>
      </div>
    </Link>
  );
}

function ListRow({ list }: { list: ListResult }) {
  const owner = list.user.displayName ?? list.user.username ?? "User";

  return (
    <Link
      href={`/lists/${list.id}`}
      className="flex items-center gap-3 w-full px-4 py-3 hover:bg-accent transition-colors group"
    >
      {/* Mini cover mosaic */}
      <div className="size-12 shrink-0 rounded-md overflow-hidden border border-border/50 bg-muted grid grid-cols-2">
        {list.coverUrls.slice(0, 4).map((url, i) => (
          <div key={i} className="relative overflow-hidden">
            <Image src={url} alt="" fill sizes="24px" className="object-cover" unoptimized />
          </div>
        ))}
        {list.coverUrls.length === 0 && (
          <div className="col-span-2 flex items-center justify-center size-full">
            <ListIcon className="size-5 text-muted-foreground/40" />
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate group-hover:text-primary transition-colors">
          {list.title}
        </p>
        <p className="text-xs text-muted-foreground truncate">
          by {owner} · {list.gameCount} game{list.gameCount !== 1 ? "s" : ""}
          {list.likeCount > 0 ? ` · ${list.likeCount} likes` : ""}
        </p>
      </div>
    </Link>
  );
}

// ---- Tab bar ----

function TabBar({
  active,
  onChange,
  counts,
}: {
  active: Tab;
  onChange: (t: Tab) => void;
  counts: { games: number; users: number; lists: number };
}) {
  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: "games", label: "Games", icon: <GamepadIcon className="size-3.5" /> },
    { key: "users", label: "Players", icon: <UserIcon className="size-3.5" /> },
    { key: "lists", label: "Lists", icon: <ListIcon className="size-3.5" /> },
  ];

  return (
    <div className="flex border-b border-border mb-0">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          onClick={() => onChange(t.key)}
          className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            active === t.key
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          {t.icon}
          {t.label}
          {counts[t.key] > 0 && (
            <span className={`ml-1 rounded-full px-1.5 py-px text-[10px] font-semibold ${
              active === t.key ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
            }`}>
              {counts[t.key]}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

// ---- Page ----

export default function SearchPage() {
  const searchParams = useSearchParams();
  const [query, setQuery]         = useState(() => {
    const q = searchParams.get("q");
    return q && q.trim().length >= 2 ? q : "";
  });
  const [results, setResults]     = useState<SearchResults | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [searched, setSearched]   = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("games");
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || trimmed.length < 2) {
      setResults(null);
      setSearched(false);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
      if (res.ok) {
        const data = await res.json() as SearchResults;
        setResults(data);
        setSearched(true);
        // Auto-switch to first tab that has results
        if (data.games.length > 0) setActiveTab("games");
        else if (data.users.length > 0) setActiveTab("users");
        else if (data.lists.length > 0) setActiveTab("lists");
      }
    } catch {
      // silently fail
    } finally {
      setIsLoading(false);
    }
  }, []);

  // On mount, auto-search the ?q= URL param (the input is pre-filled from it
  // via the initial state above).
  useEffect(() => {
    const q = searchParams.get("q");
    if (!q || q.trim().length < 2) return;
    // Deferred so no state is set synchronously inside the effect body.
    const timer = setTimeout(() => search(q), 0);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setQuery(value);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => search(value), 350);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      search(query);
    }
  };

  const handleClear = () => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    setQuery("");
    setResults(null);
    setSearched(false);
    setIsLoading(false);
  };

  const counts = {
    games: results?.games.length ?? 0,
    users: results?.users.length ?? 0,
    lists: results?.lists.length ?? 0,
  };
  const totalResults = counts.games + counts.users + counts.lists;

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 py-10">
      <h1 className="text-2xl font-bold mb-6">Search</h1>

      {/* Search input */}
      <div className="relative mb-6">
        <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder="Search games, players, and lists…"
          autoFocus
          className="w-full rounded-xl border border-input bg-card pl-11 pr-10 py-3.5 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
          aria-label="Search"
        />
        {isLoading && (
          <Loader2Icon className="absolute right-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground animate-spin" />
        )}
        {!isLoading && query && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Clear search"
          >
            <XIcon className="size-4" />
          </button>
        )}
      </div>

      {/* Results */}
      {results && totalResults > 0 && (
        <div className="rounded-xl border border-border overflow-hidden bg-card">
          <TabBar active={activeTab} onChange={setActiveTab} counts={counts} />

          <ul className="divide-y divide-border">
            {activeTab === "games" && results.games.map((g) => (
              <li key={g.id}><GameRow game={g} /></li>
            ))}
            {activeTab === "users" && results.users.map((u) => (
              <li key={u.id}><UserRow user={u} /></li>
            ))}
            {activeTab === "lists" && results.lists.map((l) => (
              <li key={l.id}><ListRow list={l} /></li>
            ))}
          </ul>

          {/* Empty tab state */}
          {((activeTab === "games" && counts.games === 0) ||
            (activeTab === "users" && counts.users === 0) ||
            (activeTab === "lists" && counts.lists === 0)) && (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No {activeTab} found for &ldquo;{query}&rdquo;
            </div>
          )}
        </div>
      )}

      {!isLoading && searched && totalResults === 0 && (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <SearchIcon className="size-10 text-muted-foreground/20" />
          <p className="text-muted-foreground text-sm">
            No results for &ldquo;{query}&rdquo;
          </p>
        </div>
      )}

      {!query && !searched && (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <SearchIcon className="size-10 text-muted-foreground/20" />
          <p className="text-muted-foreground text-sm">
            Search games, players, and lists
          </p>
        </div>
      )}
    </div>
  );
}
