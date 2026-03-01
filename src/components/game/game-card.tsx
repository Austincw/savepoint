import Link from "next/link";
import Image from "next/image";
import { Badge } from "@/components/ui/badge";
import { StarRatingDisplay } from "@/components/rating/star-rating-display";
import { GamepadIcon } from "lucide-react";

export interface GameCardProps {
  game: {
    id: string;
    slug: string;
    title: string;
    coverUrl: string | null;
    releaseDate: Date | null;
    avgRating: number | null;
    ratingCount: number;
    platforms?: Array<{
      platform: {
        name: string;
        abbreviation: string | null;
        slug: string;
      };
    }>;
  };
  /** Size variant — controls image size and text density */
  size?: "sm" | "md" | "lg";
  className?: string;
}

const sizeMap = {
  sm: { imageWidth: 120, imageHeight: 160, titleClass: "text-xs", badgeLimit: 2 },
  md: { imageWidth: 160, imageHeight: 213, titleClass: "text-sm", badgeLimit: 3 },
  lg: { imageWidth: 200, imageHeight: 267, titleClass: "text-base", badgeLimit: 4 },
} as const;

function releaseYear(date: Date | null): string | null {
  if (!date) return null;
  return new Date(date).getFullYear().toString();
}

export function GameCard({ game, size = "md", className = "" }: GameCardProps) {
  const { imageWidth, imageHeight, titleClass, badgeLimit } = sizeMap[size];
  const year = releaseYear(game.releaseDate);

  // Pick the most recognizable platform abbreviations (limit to avoid overflow)
  const platformLabels = (game.platforms ?? [])
    .slice(0, badgeLimit)
    .map((p) => p.platform.abbreviation ?? p.platform.name);

  return (
    <Link
      href={`/games/${game.slug}`}
      className={`group relative flex flex-col gap-2 ${className}`}
      aria-label={`${game.title}${year ? ` (${year})` : ""}`}
    >
      {/* Cover image */}
      <div
        className="relative overflow-hidden rounded-lg border border-border/40 bg-muted cover-aspect card-lift"
        style={{ width: imageWidth, height: imageHeight }}
      >
        {game.coverUrl ? (
          <Image
            src={game.coverUrl}
            alt={`${game.title} cover`}
            fill
            sizes={`${imageWidth}px`}
            className="object-cover transition-transform duration-300 group-hover:scale-105"
            unoptimized={game.coverUrl.startsWith("https://images.igdb.com")}
          />
        ) : (
          /* Placeholder when no cover art */
          <div className="flex h-full w-full items-center justify-center bg-muted">
            <GamepadIcon className="size-10 text-muted-foreground/40" />
          </div>
        )}

        {/* Hover gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />

        {/* Rating badge — shown on hover */}
        {game.avgRating !== null && (
          <div className="absolute bottom-2 left-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <span className="inline-flex items-center gap-0.5 rounded-sm bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-yellow-400 backdrop-blur-sm">
              ★ {game.avgRating.toFixed(1)}
            </span>
          </div>
        )}
      </div>

      {/* Metadata below cover */}
      <div className="flex flex-col gap-1" style={{ width: imageWidth }}>
        {/* Title + year */}
        <div className="flex items-start justify-between gap-1">
          <p
            className={`font-medium leading-tight text-foreground line-clamp-2 group-hover:text-primary transition-colors ${titleClass}`}
          >
            {game.title}
          </p>
          {year && (
            <span className="shrink-0 text-xs text-muted-foreground mt-px">{year}</span>
          )}
        </div>

        {/* Star rating (read-only) */}
        {game.avgRating !== null && (
          <StarRatingDisplay rating={game.avgRating} size="sm" />
        )}

        {/* Platform badges */}
        {platformLabels.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {platformLabels.map((label) => (
              <Badge
                key={label}
                variant="secondary"
                className="h-4 px-1.5 text-[10px] font-medium"
              >
                {label}
              </Badge>
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}
