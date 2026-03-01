// Server-compatible list card component.
// Shows a 2×2 cover mosaic, title, creator, and stats.

import Image from "next/image";
import Link from "next/link";
import { GamepadIcon, ListIcon } from "lucide-react";

export interface ListCardGame {
  id: string;
  slug: string;
  title: string;
  coverUrl: string | null;
}

export interface ListCardEntry {
  id: string;
  game: ListCardGame;
}

export interface ListCardUser {
  id: string;
  username: string | null;
  displayName: string | null;
  name: string | null;
  avatarUrl: string | null;
  image: string | null;
}

export interface ListCardData {
  id: string;
  title: string;
  description: string | null;
  isRanked: boolean;
  createdAt: Date | string;
  _count: { entries: number; likes: number };
  user: ListCardUser;
  entries: ListCardEntry[];
}

interface ListCardProps {
  list: ListCardData;
  showCreator?: boolean;
  className?: string;
}

export function ListCard({ list, showCreator = true, className = "" }: ListCardProps) {
  const displayName =
    list.user.displayName ?? list.user.name ?? list.user.username ?? "User";
  const username = list.user.username;

  // Pick up to 4 covers for the mosaic
  const covers = list.entries.slice(0, 4).map((e) => e.game.coverUrl);
  const hasCovers = covers.some(Boolean);

  return (
    <Link
      href={`/lists/${list.id}`}
      className={`group flex flex-col gap-3 ${className}`}
    >
      {/* Cover mosaic */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-border/50 bg-muted card-lift">
        {hasCovers ? (
          <div className="grid h-full w-full grid-cols-2 grid-rows-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="relative overflow-hidden bg-muted">
                {covers[i] ? (
                  <Image
                    src={covers[i]!}
                    alt=""
                    fill
                    sizes="50vw"
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                    unoptimized
                  />
                ) : (
                  <div className="flex h-full items-center justify-center">
                    <GamepadIcon className="size-5 text-muted-foreground/30" />
                  </div>
                )}
              </div>
            ))}
            {/* Overlay on hover */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        ) : (
          <div className="flex h-full items-center justify-center">
            <ListIcon className="size-10 text-muted-foreground/20" />
          </div>
        )}

        {/* Ranked badge */}
        {list.isRanked && (
          <div className="absolute top-2 right-2 rounded-full bg-black/70 backdrop-blur-sm px-2 py-0.5 text-[10px] font-semibold text-yellow-400">
            Ranked
          </div>
        )}
      </div>

      {/* Info */}
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium leading-snug group-hover:text-primary transition-colors line-clamp-2">
          {list.title}
        </p>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{list._count.entries} game{list._count.entries !== 1 ? "s" : ""}</span>
          {list._count.likes > 0 && (
            <>
              <span>·</span>
              <span>{list._count.likes} like{list._count.likes !== 1 ? "s" : ""}</span>
            </>
          )}
        </div>

        {showCreator && username && (
          <p className="text-xs text-muted-foreground truncate">
            by{" "}
            <span className="font-medium text-foreground/70 hover:text-primary transition-colors">
              {displayName}
            </span>
          </p>
        )}
      </div>
    </Link>
  );
}
