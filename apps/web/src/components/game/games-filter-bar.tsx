"use client";

import { useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { XIcon, Loader2Icon } from "lucide-react";
import { IGDB_GENRES, IGDB_PLATFORMS } from "@/lib/game-filters";

export { IGDB_GENRES, IGDB_PLATFORMS };

// ---- Component ----

export function GamesFilterBar() {
  const router   = useRouter();
  const pathname = usePathname();
  const params   = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const activeGenres    = params.getAll("genre").map(Number);
  const activePlatforms = params.getAll("platform").map(Number);
  const hasFilters      = activeGenres.length > 0 || activePlatforms.length > 0;

  function toggle(key: "genre" | "platform", id: number) {
    const next     = new URLSearchParams(params.toString());
    const existing = params.getAll(key);
    next.delete(key);
    if (existing.includes(String(id))) {
      existing.filter((v) => v !== String(id)).forEach((v) => next.append(key, v));
    } else {
      existing.forEach((v) => next.append(key, v));
      next.append(key, String(id));
    }
    startTransition(() => {
      router.replace(`${pathname}?${next.toString()}`);
    });
  }

  function clearFilters() {
    startTransition(() => {
      router.replace(pathname);
    });
  }

  const chipBase =
    "inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap";
  const chipActive =
    "bg-primary text-primary-foreground border-primary";
  const chipInactive =
    "border-border text-muted-foreground hover:text-foreground hover:border-border/80 hover:bg-accent/60";

  return (
    <div className={`flex flex-col gap-3 transition-opacity duration-150 ${isPending ? "opacity-60" : "opacity-100"}`}>
      {/* Genre row */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide">
        <span className="shrink-0 text-xs font-semibold text-muted-foreground uppercase tracking-wider mr-1">
          Genre
        </span>
        {IGDB_GENRES.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => toggle("genre", g.id)}
            disabled={isPending}
            className={`${chipBase} ${activeGenres.includes(g.id) ? chipActive : chipInactive}`}
          >
            {g.name}
          </button>
        ))}
      </div>

      {/* Platform row */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide">
        <span className="shrink-0 text-xs font-semibold text-muted-foreground uppercase tracking-wider mr-1">
          Platform
        </span>
        {IGDB_PLATFORMS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => toggle("platform", p.id)}
            disabled={isPending}
            title={p.fullName}
            className={`${chipBase} ${activePlatforms.includes(p.id) ? chipActive : chipInactive}`}
          >
            {p.name}
          </button>
        ))}
      </div>

      {/* Active filter summary + clear */}
      {hasFilters && (
        <div className="flex items-center gap-3">
          {isPending ? (
            <Loader2Icon className="size-3 animate-spin text-muted-foreground" />
          ) : (
            <span className="text-xs text-muted-foreground">
              {activeGenres.length + activePlatforms.length} filter{activeGenres.length + activePlatforms.length !== 1 ? "s" : ""} active
            </span>
          )}
          <button
            type="button"
            onClick={clearFilters}
            disabled={isPending}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <XIcon className="size-3" />
            Clear all
          </button>
        </div>
      )}
    </div>
  );
}
