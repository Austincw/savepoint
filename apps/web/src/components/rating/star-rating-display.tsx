// Server-compatible read-only star display (no "use client" required)

const STAR_COUNT = 5;

export interface StarRatingDisplayProps {
  rating: number | null;
  size?: "sm" | "md" | "lg";
  showText?: boolean;
}

const sizeMap = {
  sm: { starSize: 12, textClass: "text-xs" },
  md: { starSize: 16, textClass: "text-sm" },
  lg: { starSize: 20, textClass: "text-base" },
} as const;

/**
 * Read-only star SVG. fill: 0 = empty, 0.5 = half, 1 = full.
 */
function StarSvg({ fill, size, index }: { fill: 0 | 0.5 | 1; size: number; index: number }) {
  const gradientId = `display-half-${index}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {fill === 0.5 && (
        <defs>
          <linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="0">
            <stop offset="50%" stopColor="var(--star-filled)" />
            <stop offset="50%" stopColor="var(--star-empty)" />
          </linearGradient>
        </defs>
      )}
      <path
        d="M12 2l2.9 6.3 6.8.6-5 4.7 1.5 6.8L12 17l-6.2 3.4 1.5-6.8-5-4.7 6.8-.6z"
        fill={
          fill === 1
            ? "var(--star-filled)"
            : fill === 0.5
            ? `url(#${gradientId})`
            : "var(--star-empty)"
        }
      />
    </svg>
  );
}

function getStarFill(rating: number, position: number): 0 | 0.5 | 1 {
  if (rating >= position) return 1;
  if (rating >= position - 0.5) return 0.5;
  return 0;
}

export function StarRatingDisplay({
  rating,
  size = "sm",
  showText = false,
}: StarRatingDisplayProps) {
  const { starSize, textClass } = sizeMap[size];

  if (rating === null) {
    if (!showText) return null;
    return (
      <span className={`${textClass} text-muted-foreground`} aria-label="No rating">
        No rating
      </span>
    );
  }

  // Clamp rating to valid range
  const clampedRating = Math.max(0, Math.min(5, rating));

  return (
    <div
      className="inline-flex items-center gap-1"
      role="img"
      aria-label={`${clampedRating.toFixed(1)} out of 5 stars`}
    >
      <div className="flex items-center gap-px">
        {Array.from({ length: STAR_COUNT }, (_, i) => (
          <StarSvg
            key={i}
            index={i}
            size={starSize}
            fill={getStarFill(clampedRating, i + 1)}
          />
        ))}
      </div>

      {showText && (
        <span
          className={`tabular-nums font-medium ${textClass}`}
          style={{ color: "var(--star-filled)" }}
        >
          {clampedRating.toFixed(1)}
        </span>
      )}
    </div>
  );
}
