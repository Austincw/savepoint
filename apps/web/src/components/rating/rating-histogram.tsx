// Server-compatible rating histogram — no "use client" needed.
// Reads the ratingHistogram JSON from the Game model:
// { "0.5": count, "1.0": count, ..., "5.0": count }

export interface RatingHistogramProps {
  histogram: Record<string, number> | null | undefined;
  totalCount: number;
  avgRating: number | null | undefined;
  className?: string;
}

// Full-star buckets only (group 0.5 + 1.0 → "1 star", etc.)
// Shown as 5 bars for visual clarity, labeled 1–5
const FULL_STARS = [1, 2, 3, 4, 5] as const;

function getFullStarCount(histogram: Record<string, number>, star: number): number {
  const half = (star - 0.5).toFixed(1);
  const full = star.toFixed(1);
  return (histogram[half] ?? 0) + (histogram[full] ?? 0);
}

export function RatingHistogram({
  histogram,
  totalCount,
  avgRating,
  className = "",
}: RatingHistogramProps) {
  if (!histogram || totalCount === 0) {
    return (
      <div className={`text-sm text-muted-foreground ${className}`}>
        No ratings yet
      </div>
    );
  }

  // Compute per-star counts and find the max for bar scaling
  const counts = FULL_STARS.map((star) => ({
    star,
    count: getFullStarCount(histogram, star),
  }));
  const maxCount = Math.max(...counts.map((c) => c.count), 1);

  return (
    <div className={`flex flex-col gap-2 ${className}`} aria-label="Rating distribution">
      {/* Average + total */}
      <div className="flex items-baseline gap-2 mb-1">
        {avgRating !== null && avgRating !== undefined && (
          <span
            className="text-2xl font-bold tabular-nums"
            style={{ color: "var(--star-filled)" }}
          >
            {avgRating.toFixed(2)}
          </span>
        )}
        <span className="text-xs text-muted-foreground">
          {totalCount.toLocaleString()} rating{totalCount !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Bars — 5 → 1 (highest first, Letterboxd style) */}
      <div className="flex flex-col gap-1">
        {[...counts].reverse().map(({ star, count }) => {
          const pct = (count / maxCount) * 100;
          const displayPct = totalCount > 0 ? ((count / totalCount) * 100).toFixed(0) : "0";

          return (
            <div key={star} className="flex items-center gap-2">
              {/* Star label */}
              <span className="w-4 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                {star}
              </span>

              {/* Bar */}
              <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: "var(--star-filled)",
                    opacity: 0.75 + (pct / 100) * 0.25,
                  }}
                  aria-label={`${star} stars: ${count} ratings (${displayPct}%)`}
                />
              </div>

              {/* Count */}
              <span className="w-8 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">
                {count > 999 ? `${(count / 1000).toFixed(1)}k` : count}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
