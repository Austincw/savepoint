"use client";

import { useState, useRef, useCallback, useEffect, useId } from "react";
import { useRouter, usePathname } from "next/navigation";
import Image from "next/image";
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
}

interface UserResult {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  gamesLogged: number;
}

interface ListResult {
  id: string;
  title: string;
  gameCount: number;
  user: { username: string | null; displayName: string | null };
  coverUrls: string[];
}

interface SearchResults {
  games: GameResult[];
  users: UserResult[];
  lists: ListResult[];
}

// Flat item used for keyboard navigation
type NavItem =
  | { kind: "game"; data: GameResult }
  | { kind: "user"; data: UserResult }
  | { kind: "list"; data: ListResult };

// ---- Helpers ----

function releaseYear(date: string | null) {
  if (!date) return null;
  return new Date(date).getFullYear();
}

function itemUrl(item: NavItem): string {
  if (item.kind === "game") return `/games/${item.data.slug}`;
  if (item.kind === "user") return `/users/${item.data.username ?? ""}`;
  return `/lists/${item.data.id}`;
}

// ---- Component ----

export function NavSearchBox() {
  const router = useRouter();
  const pathname = usePathname();
  const listboxId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  // Flatten all results into a single navigable list (games first, then users, then lists)
  const flatItems: NavItem[] = results
    ? [
        ...results.games.slice(0, 5).map((g): NavItem => ({ kind: "game", data: g })),
        ...results.users.slice(0, 3).map((u): NavItem => ({ kind: "user", data: u })),
        ...results.lists.slice(0, 3).map((l): NavItem => ({ kind: "list", data: l })),
      ]
    : [];

  const totalResults = flatItems.length;

  const search = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || trimmed.length < 2) {
      setResults(null);
      setIsOpen(false);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
      if (res.ok) {
        const data = await res.json() as SearchResults;
        setResults(data);
        setIsOpen(true);
        setActiveIndex(-1);
      }
    } catch {
      // silently fail
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setQuery(value);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    if (!value.trim()) {
      setResults(null);
      setIsOpen(false);
      return;
    }
    debounceTimer.current = setTimeout(() => search(value), 300);
  };

  const navigateToItem = (item: NavItem) => {
    router.push(itemUrl(item));
    close();
  };

  const navigateToSearch = (q: string) => {
    router.push(`/search?q=${encodeURIComponent(q)}`);
    // Close dropdown but don't clear query until after navigation starts
    setIsOpen(false);
    setActiveIndex(-1);
    setResults(null);
    setQuery("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, totalResults - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, -1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0 && flatItems[activeIndex]) {
        navigateToItem(flatItems[activeIndex]);
      } else if (query.trim()) {
        navigateToSearch(query.trim());
      }
    } else if (e.key === "Escape") {
      close();
    }
  };

  const close = () => {
    setIsOpen(false);
    setActiveIndex(-1);
    setQuery("");
    setResults(null);
  };

  const handleClear = () => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    close();
    inputRef.current?.focus();
  };

  // Close on click-outside
  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  // Hide on the dedicated search page
  if (pathname === "/search") return null;

  // Build a running index offset so each section knows its flat index start
  const gameCount  = results?.games.slice(0, 5).length ?? 0;
  const userCount  = results?.users.slice(0, 3).length ?? 0;

  return (
    <div ref={containerRef} className="relative w-full max-w-xs">
      {/* Input */}
      <div className="relative">
        <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 size-4 shrink-0 text-muted-foreground pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeIndex >= 0 ? `nav-search-item-${activeIndex}` : undefined}
          value={query}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={() => { if (results && totalResults > 0) setIsOpen(true); }}
          placeholder="Search games, players, lists…"
          className="w-full rounded-md border border-border bg-muted/40 pl-9 pr-8 py-1.5 text-sm text-muted-foreground placeholder:text-muted-foreground hover:bg-muted hover:text-foreground hover:border-border/80 focus:bg-muted focus:text-foreground focus:border-ring focus:outline-none transition-colors"
        />
        {isLoading && (
          <Loader2Icon className="absolute right-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground animate-spin" />
        )}
        {!isLoading && query && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Clear search"
          >
            <XIcon className="size-3.5" />
          </button>
        )}
      </div>

      {/* Dropdown */}
      {isOpen && totalResults > 0 && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label="Search results"
          className="absolute left-0 right-0 top-full mt-1 z-50 rounded-xl border border-border bg-card shadow-lg overflow-hidden"
        >
          {/* Games section */}
          {results && results.games.length > 0 && (
            <>
              <li role="presentation" className="px-3 pt-2 pb-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <GamepadIcon className="size-3" /> Games
                </span>
              </li>
              {results.games.slice(0, 5).map((game, i) => (
                <li key={game.id} id={`nav-search-item-${i}`} role="option" aria-selected={i === activeIndex}>
                  <button
                    type="button"
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={() => navigateToItem({ kind: "game", data: game })}
                    onMouseEnter={() => setActiveIndex(i)}
                    className={`flex items-center gap-2.5 w-full px-3 py-2 text-left transition-colors ${
                      i === activeIndex ? "bg-accent" : "hover:bg-accent/60"
                    }`}
                  >
                    <div className="relative size-8 shrink-0 overflow-hidden rounded border border-border/50 bg-muted">
                      {game.coverUrl ? (
                        <Image src={game.coverUrl} alt={game.title} fill sizes="32px" className="object-cover" unoptimized />
                      ) : (
                        <div className="flex size-full items-center justify-center">
                          <GamepadIcon className="size-3.5 text-muted-foreground/40" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate text-foreground">{game.title}</p>
                      <div className="flex items-center gap-1.5">
                        {releaseYear(game.releaseDate) && (
                          <span className="text-xs text-muted-foreground">{releaseYear(game.releaseDate)}</span>
                        )}
                        {game.avgRating !== null && game.avgRating > 0 && (
                          <StarRatingDisplay rating={game.avgRating} size="sm" />
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </>
          )}

          {/* Players section */}
          {results && results.users.length > 0 && (
            <>
              <li role="presentation" className={`px-3 pb-1 ${results.games.length > 0 ? "pt-2 border-t border-border/60" : "pt-2"}`}>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <UserIcon className="size-3" /> Players
                </span>
              </li>
              {results.users.slice(0, 3).map((user, i) => {
                const flatIdx = gameCount + i;
                const displayName = user.displayName ?? user.username ?? "User";
                return (
                  <li key={user.id} id={`nav-search-item-${flatIdx}`} role="option" aria-selected={flatIdx === activeIndex}>
                    <button
                      type="button"
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={() => navigateToItem({ kind: "user", data: user })}
                      onMouseEnter={() => setActiveIndex(flatIdx)}
                      className={`flex items-center gap-2.5 w-full px-3 py-2 text-left transition-colors ${
                        flatIdx === activeIndex ? "bg-accent" : "hover:bg-accent/60"
                      }`}
                    >
                      <div className="relative size-8 shrink-0 overflow-hidden rounded-full border border-border/50 bg-muted">
                        {user.avatarUrl ? (
                          <Image src={user.avatarUrl} alt={displayName} fill sizes="32px" className="object-cover" />
                        ) : (
                          <div className="flex size-full items-center justify-center">
                            <UserIcon className="size-3.5 text-muted-foreground/40" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate text-foreground">{displayName}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {user.username ? `@${user.username}` : ""}
                          {user.gamesLogged > 0 ? ` · ${user.gamesLogged} games` : ""}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </>
          )}

          {/* Lists section */}
          {results && results.lists.length > 0 && (
            <>
              <li role="presentation" className={`px-3 pb-1 ${(results.games.length > 0 || results.users.length > 0) ? "pt-2 border-t border-border/60" : "pt-2"}`}>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <ListIcon className="size-3" /> Lists
                </span>
              </li>
              {results.lists.slice(0, 3).map((list, i) => {
                const flatIdx = gameCount + userCount + i;
                const owner = list.user.displayName ?? list.user.username ?? "User";
                return (
                  <li key={list.id} id={`nav-search-item-${flatIdx}`} role="option" aria-selected={flatIdx === activeIndex}>
                    <button
                      type="button"
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={() => navigateToItem({ kind: "list", data: list })}
                      onMouseEnter={() => setActiveIndex(flatIdx)}
                      className={`flex items-center gap-2.5 w-full px-3 py-2 text-left transition-colors ${
                        flatIdx === activeIndex ? "bg-accent" : "hover:bg-accent/60"
                      }`}
                    >
                      {/* Mini mosaic */}
                      <div className="size-8 shrink-0 overflow-hidden rounded border border-border/50 bg-muted grid grid-cols-2">
                        {list.coverUrls.slice(0, 4).map((url, ci) => (
                          <div key={ci} className="relative overflow-hidden">
                            <Image src={url} alt="" fill sizes="16px" className="object-cover" unoptimized />
                          </div>
                        ))}
                        {list.coverUrls.length === 0 && (
                          <div className="col-span-2 flex items-center justify-center size-full">
                            <ListIcon className="size-3.5 text-muted-foreground/40" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate text-foreground">{list.title}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          by {owner} · {list.gameCount} game{list.gameCount !== 1 ? "s" : ""}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </>
          )}

          {/* See all footer */}
          <li role="option" aria-selected={false}>
            <button
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => navigateToSearch(query.trim())}
              className="flex items-center justify-center w-full px-3 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-accent/60 border-t border-border transition-colors"
            >
              See all results for &ldquo;{query}&rdquo;
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
