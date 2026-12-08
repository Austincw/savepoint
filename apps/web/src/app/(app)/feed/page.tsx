import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { getFeedPage } from "@/server/queries/feed";
import { getTrendingIgdbGames, getAnticipatedIgdbGames } from "@/lib/igdb";
import { StarRatingDisplay } from "@/components/rating/star-rating-display";
import { GamepadIcon, RssIcon, TrendingUpIcon, CalendarIcon, ClockIcon } from "lucide-react";
import Image from "next/image";
import type { ActivityItem } from "@/server/queries/feed";
import type { IgdbGame } from "@/lib/igdb";

export const metadata: Metadata = {
  title: "Feed — Savepoint",
};

// Never cache the feed — always fresh
export const dynamic = "force-dynamic";

// ---- Helpers ----

function timeAgo(date: Date | string): string {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// Human-readable verb for each status value
const STATUS_VERBS: Record<string, string> = {
  PLAYING:      "is now playing",
  BEATEN:       "beat",
  COMPLETED:    "100% completed",
  DROPPED:      "dropped",
  WANT_TO_PLAY: "wants to play",
  BACKLOG:      "added to backlog",
  SHELVED:      "shelved",
};

function formatPlaytime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function getActivityText(item: ActivityItem): string {
  const meta = (item.metadata ?? {}) as Record<string, unknown>;
  switch (item.type) {
    case "LOG_GAME":    return "logged";
    case "POST_REVIEW": return "reviewed";
    case "FOLLOW_USER": return "followed";
    case "ADD_TO_LIST": return "added a game to";
    case "CREATE_LIST": return "created a list";
    case "UPDATE_STATUS": {
      const status = meta.status as string | undefined;
      const prev   = meta.previousStatus as string | undefined;
      // Only show status verb when it actually changed
      if (status && status !== prev && STATUS_VERBS[status]) {
        return STATUS_VERBS[status];
      }
      return "updated their log for";
    }
    default: return "updated";
  }
}

// ---- Activity feed items ----

function ActivityCard({ item }: { item: ActivityItem }) {
  const user = item.user;
  const displayName = user.displayName ?? user.name ?? user.username ?? "Someone";
  const username = user.username;
  const avatarSrc = user.avatarUrl ?? user.image;
  const metadata = (item.metadata ?? {}) as Record<string, unknown>;

  return (
    <article className="flex gap-3 py-4 border-b border-border last:border-0">
      {/* Avatar */}
      <Link
        href={username ? `/users/${username}` : "#"}
        className="relative size-9 shrink-0 overflow-hidden rounded-full bg-muted hover:ring-2 hover:ring-primary/50 transition-all"
      >
        {avatarSrc ? (
          <Image src={avatarSrc} alt={displayName} fill sizes="36px" className="object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center text-xs font-semibold text-muted-foreground bg-primary/10">
            {displayName.slice(0, 2).toUpperCase()}
          </div>
        )}
      </Link>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-1.5 flex-wrap">
          <Link
            href={username ? `/users/${username}` : "#"}
            className="text-sm font-semibold hover:text-primary transition-colors"
          >
            {displayName}
          </Link>
          <span className="text-sm text-muted-foreground">{getActivityText(item)}</span>
          {item.type === "FOLLOW_USER" && (
            <Link
              href={metadata.targetUsername ? `/users/${metadata.targetUsername}` : "#"}
              className="text-sm font-medium hover:text-primary transition-colors"
            >
              {(metadata.targetDisplayName as string | null) ?? (metadata.targetUsername as string | null) ?? "someone"}
            </Link>
          )}
          {item.game && (
            <Link
              href={`/games/${item.game.slug}`}
              className="text-sm font-medium hover:text-primary transition-colors truncate"
            >
              {item.game.title}
            </Link>
          )}
          {item.list && !item.game && (
            <Link
              href={`/lists/${item.list.id}`}
              className="text-sm font-medium hover:text-primary transition-colors truncate"
            >
              {item.list.title}
            </Link>
          )}
          <span className="text-xs text-muted-foreground ml-auto shrink-0">{timeAgo(item.createdAt)}</span>
        </div>

        {/* Review body preview */}
        {item.review?.body && (
          <div className="mt-2 rounded-lg bg-muted/40 border border-border/60 p-3">
            {item.review.rating !== null && (
              <div className="mb-1.5">
                <StarRatingDisplay rating={item.review.rating} size="sm" />
              </div>
            )}
            <p className="text-sm text-foreground/80 line-clamp-3 leading-relaxed">
              {item.review.hasSpoilers ? (
                <span className="italic text-muted-foreground">
                  [Contains spoilers — view review to read]
                </span>
              ) : (
                item.review.body
              )}
            </p>
          </div>
        )}

        {/* Log activity detail strip — status badge + rating + playtime */}
        {(item.type === "LOG_GAME" || item.type === "UPDATE_STATUS") && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {typeof metadata.status === "string" && (
              <span className="inline-flex items-center rounded-full border border-border/60 bg-muted/60 px-2 py-0.5 text-xs font-medium text-foreground/80">
                {metadata.status === "PLAYING"      ? "Playing"
                : metadata.status === "BEATEN"      ? "Beaten"
                : metadata.status === "COMPLETED"   ? "Completed 100%"
                : metadata.status === "DROPPED"     ? "Dropped"
                : metadata.status === "WANT_TO_PLAY"? "Want to Play"
                : metadata.status === "BACKLOG"     ? "Backlog"
                : metadata.status === "SHELVED"     ? "Shelved"
                : metadata.status}
              </span>
            )}
            {typeof metadata.rating === "number" && (
              <StarRatingDisplay rating={metadata.rating} size="sm" showText />
            )}
            {typeof metadata.playtimeMinutes === "number" && metadata.playtimeMinutes > 0 && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <ClockIcon className="size-3" />
                {formatPlaytime(metadata.playtimeMinutes)}
              </span>
            )}
          </div>
        )}

        {/* Game cover thumbnail */}
        {item.game?.coverUrl && (
          <Link href={`/games/${item.game.slug}`} className="mt-2 inline-block group">
            <div className="relative size-12 overflow-hidden rounded-md border border-border/50 bg-muted">
              <Image
                src={item.game.coverUrl}
                alt={item.game.title}
                fill
                sizes="48px"
                className="object-cover group-hover:scale-105 transition-transform"
                unoptimized
              />
            </div>
          </Link>
        )}
      </div>
    </article>
  );
}

// ---- Gaming news sidebar ----

function igdbCoverUrl(imageId: string) {
  return `https://images.igdb.com/igdb/image/upload/t_cover_small/${imageId}.jpg`;
}

function GamingSidebarCard({ game, badge }: { game: IgdbGame; badge?: string }) {
  const coverUrl = game.cover?.image_id ? igdbCoverUrl(game.cover.image_id) : null;
  const year = game.first_release_date
    ? new Date(game.first_release_date * 1000).getFullYear()
    : null;

  return (
    <Link
      href={`/games/${game.slug}`}
      className="flex items-center gap-2.5 py-2 hover:bg-accent/40 -mx-3 px-3 rounded-lg transition-colors group"
    >
      <div className="relative size-9 shrink-0 overflow-hidden rounded border border-border/50 bg-muted">
        {coverUrl ? (
          <Image
            src={coverUrl}
            alt={`${game.name} cover`}
            fill
            sizes="36px"
            className="object-cover"
            unoptimized
          />
        ) : (
          <div className="flex size-full items-center justify-center">
            <GamepadIcon className="size-4 text-muted-foreground/40" />
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate group-hover:text-primary transition-colors leading-tight">
          {game.name}
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">
          {badge ?? (year ? String(year) : null)}
        </p>
      </div>
    </Link>
  );
}

function GamingNewsSidebar({
  trending,
  anticipated,
}: {
  trending: IgdbGame[];
  anticipated: IgdbGame[];
}) {
  return (
    <aside className="space-y-6">
      {/* Trending now */}
      {trending.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4">
          <Link
            href="/games/trending#trending"
            className="flex items-center gap-2 mb-3 group w-fit"
          >
            <TrendingUpIcon className="size-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
              Trending across gaming
            </h2>
          </Link>
          <div className="space-y-0.5">
            {trending.slice(0, 5).map((game) => (
              <GamingSidebarCard key={game.id} game={game} />
            ))}
          </div>
          <Link
            href="/games/trending#trending"
            className="mt-3 block text-xs text-muted-foreground hover:text-primary transition-colors"
          >
            See all trending →
          </Link>
        </div>
      )}

      {/* Coming soon */}
      {anticipated.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4">
          <Link
            href="/games/trending#coming-soon"
            className="flex items-center gap-2 mb-3 group w-fit"
          >
            <CalendarIcon className="size-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
              Coming soon
            </h2>
          </Link>
          <div className="space-y-0.5">
            {anticipated.slice(0, 5).map((game) => (
              <GamingSidebarCard
                key={game.id}
                game={game}
                badge={
                  game.first_release_date
                    ? new Date(game.first_release_date * 1000).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })
                    : "TBA"
                }
              />
            ))}
          </div>
          <Link
            href="/games/trending#coming-soon"
            className="mt-3 block text-xs text-muted-foreground hover:text-primary transition-colors"
          >
            See all upcoming →
          </Link>
        </div>
      )}

      <div className="text-center">
        <Link
          href="/games"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
        >
          Browse all games →
        </Link>
      </div>
    </aside>
  );
}

// ---- Page ----

export default async function FeedPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/feed");

  // Fetch social feed + gaming news in parallel
  const [feedData, trendingGames, anticipatedGames] = await Promise.all([
    getFeedPage(session.user.id),
    getTrendingIgdbGames(5).catch(() => [] as IgdbGame[]),
    getAnticipatedIgdbGames(5).catch(() => [] as IgdbGame[]),
  ]);

  const hasNewsSidebar = trendingGames.length > 0 || anticipatedGames.length > 0;

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="text-2xl font-bold flex items-center gap-2 mb-8">
        <RssIcon className="size-6 text-primary" />
        Your feed
      </h1>

      <div className={`gap-8 ${hasNewsSidebar ? "lg:grid lg:grid-cols-[1fr_280px]" : ""}`}>
        {/* Social feed */}
        <div>
          {feedData.items.length === 0 ? (
            <div className="flex flex-col items-center gap-6 py-20 text-center">
              <RssIcon className="size-12 text-muted-foreground/20" />
              <div>
                <p className="text-lg font-medium mb-2">Your feed is empty</p>
                <p className="text-muted-foreground text-sm max-w-sm">
                  Follow other players and log games to see activity here.
                </p>
              </div>
              <Link
                href="/games"
                className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                <GamepadIcon className="size-4" />
                Browse games
              </Link>
            </div>
          ) : (
            <div>
              {feedData.items.map((item) => (
                <ActivityCard key={item.id} item={item} />
              ))}

              {feedData.hasMore && (
                <div className="pt-6 text-center">
                  <Link
                    href={`/feed?cursor=${feedData.nextCursor}`}
                    className="text-sm text-primary hover:underline"
                  >
                    Load older activity →
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Gaming news sidebar (desktop) */}
        {hasNewsSidebar && (
          <div className="hidden lg:block">
            <GamingNewsSidebar trending={trendingGames} anticipated={anticipatedGames} />
          </div>
        )}
      </div>

      {/* Gaming news — mobile (below social feed) */}
      {hasNewsSidebar && (
        <div className="mt-10 lg:hidden">
          <h2 className="text-lg font-semibold mb-4">Now in Gaming</h2>
          <GamingNewsSidebar trending={trendingGames} anticipated={anticipatedGames} />
        </div>
      )}
    </div>
  );
}
