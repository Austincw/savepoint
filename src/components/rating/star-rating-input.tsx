"use client";

import { useState, useCallback, useRef } from "react";
import { XIcon } from "lucide-react";

const STAR_COUNT = 5;
const RATINGS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5] as const;

type RatingValue = (typeof RATINGS)[number];

export interface StarRatingInputProps {
  value: number | null;
  onChange: (rating: number | null) => void;
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
}

const sizeMap = {
  sm: { starSize: 16, gap: 2, clearSize: "size-3" },
  md: { starSize: 24, gap: 4, clearSize: "size-4" },
  lg: { starSize: 32, gap: 4, clearSize: "size-5" },
} as const;

/**
 * StarSvg renders a single star SVG.
 * fill: 0 = empty, 0.5 = half, 1 = full
 */
function StarSvg({
  fill,
  size,
  index,
}: {
  fill: 0 | 0.5 | 1;
  size: number;
  index: number;
}) {
  const gradientId = `half-star-${index}`;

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
        strokeWidth={0}
      />
    </svg>
  );
}

export function StarRatingInput({
  value,
  onChange,
  size = "md",
  disabled = false,
}: StarRatingInputProps) {
  const { starSize, gap, clearSize } = sizeMap[size];
  const [hoverValue, setHoverValue] = useState<number | null>(null);

  // Reference to the stars container for coordinate calculations
  const starsRef = useRef<HTMLDivElement>(null);

  const displayValue = hoverValue ?? value;

  /**
   * Compute a 0.5-precision rating value from mouse position within the star container.
   */
  const getRatingFromMouse = useCallback(
    (e: React.MouseEvent<HTMLDivElement>): RatingValue => {
      const el = starsRef.current;
      if (!el) return 1;

      const rect = el.getBoundingClientRect();
      const totalWidth = rect.width;
      const starWidth = totalWidth / STAR_COUNT;
      const relativeX = Math.max(0, Math.min(e.clientX - rect.left, totalWidth - 1));

      const starIndex = Math.floor(relativeX / starWidth); // 0–4
      const posInStar = (relativeX % starWidth) / starWidth; // 0–1

      const rawRating = starIndex + (posInStar < 0.5 ? 0.5 : 1);
      // Clamp to valid range
      return Math.max(0.5, Math.min(5, rawRating)) as RatingValue;
    },
    []
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (disabled) return;
      setHoverValue(getRatingFromMouse(e));
    },
    [disabled, getRatingFromMouse]
  );

  const handleMouseLeave = useCallback(() => {
    if (disabled) return;
    setHoverValue(null);
  }, [disabled]);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (disabled) return;
      const rating = getRatingFromMouse(e);
      // Clicking the same rating toggles it off
      if (rating === value) {
        onChange(null);
      } else {
        onChange(rating);
      }
    },
    [disabled, getRatingFromMouse, onChange, value]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (disabled) return;
      const current = value ?? 0;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        e.preventDefault();
        const next = Math.min(5, current + 0.5) as RatingValue;
        onChange(next);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        e.preventDefault();
        const next = current - 0.5;
        onChange(next <= 0 ? null : (next as RatingValue));
      } else if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        onChange(null);
      }
    },
    [disabled, value, onChange]
  );

  // Compute fill level (0 | 0.5 | 1) for each star position 1–5
  const getStarFill = (position: number): 0 | 0.5 | 1 => {
    if (displayValue === null) return 0;
    if (displayValue >= position) return 1;
    if (displayValue >= position - 0.5) return 0.5;
    return 0;
  };

  return (
    <div className="flex items-center gap-2">
      {/* Interactive stars container */}
      <div
        ref={starsRef}
        role="slider"
        aria-label="Star rating"
        aria-valuemin={0.5}
        aria-valuemax={5}
        aria-valuenow={value ?? 0}
        aria-valuetext={value !== null ? `${value} out of 5 stars` : "No rating"}
        tabIndex={disabled ? -1 : 0}
        className={`flex items-center select-none ${
          disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
        }`}
        style={{ gap }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
      >
        {Array.from({ length: STAR_COUNT }, (_, i) => (
          <StarSvg
            key={i}
            index={i}
            size={starSize}
            fill={getStarFill(i + 1)}
          />
        ))}
      </div>

      {/* Numeric value display */}
      {displayValue !== null && (
        <span
          className="tabular-nums text-sm font-medium"
          style={{ color: "var(--star-filled)", minWidth: "2ch" }}
        >
          {displayValue.toFixed(1)}
        </span>
      )}

      {/* Clear rating button */}
      {value !== null && !disabled && (
        <button
          type="button"
          onClick={() => onChange(null)}
          className={`${clearSize} text-muted-foreground hover:text-foreground transition-colors rounded-full`}
          aria-label="Remove rating"
        >
          <XIcon className="size-full" />
        </button>
      )}
    </div>
  );
}
