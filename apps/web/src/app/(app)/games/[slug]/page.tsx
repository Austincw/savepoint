import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { getOrSyncGame } from "@/server/igdb/sync";
import { getUserGameLog, getGameReviews, getGameStats } from "@/server/queries/games";
import { Badge } from "@/components/ui/badge";
import { StarRatingDisplay } from "@/components/rating/star-rating-display";
import { RatingHistogram } from "@/components/rating/rating-histogram";
import { ReviewCard } from "@/components/review/review-card";
import { LogModal, type ExistingReview } from "@/components/log/log-modal";
import { GameCard } from "@/components/game/game-card";
import { prisma } from "@/lib/prisma";
import { getUserGameReview } from "@/server/queries/games";
import { AddToListButton } from "@/components/list/add-to-list-button";
import { getUserLists, getListIdsContainingGame, getListsByGame } from "@/server/queries/lists";
import { AchievementGrid } from "@/components/achievement/achievement-grid";
import { AchievementProgress } from "@/components/achievement/achievement-progress";
import { getAllUserAchievementsForGame, getUserPlatformAccounts } from "@/server/queries/platform-accounts";
import type { ExternalPlatform } from "@/lib/db";
import {
  CalendarIcon,
  UsersIcon,
  StarIcon,
  ClockIcon,
  BuildingIcon,
  PenLineIcon,
  PlusIcon,
} from "lucide-react";

// Mirror the CompletionStatus enum from @/generated/prisma
// (avoids importing from the generated module which may not be built yet)
type CompletionStatus =
  | "PLAYING"
  | "BEATEN"
  | "COMPLETED"
  | "DROPPED"
  | "WANT_TO_PLAY"
  | "BACKLOG"
  | "SHELVED";

// ISR — revalidate game pages every 1 hour
export const revalidate = 3600;

// ---- Types ----

interface GamePageProps {
  params: Promise<{ slug: string }>;
}

// ---- Metadata ----

export async function generateMetadata({ params }: GamePageProps): Promise<Metadata> {
  const { slug } = await params;
  const game = await getOrSyncGame(slug);

  if (!game) {
    return { title: "Game Not Found" };
  }

  const description = game.summary
    ? game.summary.slice(0, 160)
    : `Discover and log ${game.title} on Savepoint.`;

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://savepoint.app";
  const ogParams = new URLSearchParams({
    title: game.title,
    subtitle: description,
    type: "game",
    ...(game.coverUrl ? { coverUrl: game.coverUrl } : {}),
  });
  const ogImageUrl = `${appUrl}/api/og?${ogParams.toString()}`;

  return {
    title: game.title,
    description,
    openGraph: {
      title: game.title,
      description,
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: game.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: game.title,
      description,
      images: [ogImageUrl],
    },
  };
}

// ---- Status helpers ----

const STATUS_LABELS: Record<CompletionStatus, string> = {
  PLAYING: "Playing",
  BEATEN: "Beaten",
  COMPLETED: "Completed",
  DROPPED: "Dropped",
  WANT_TO_PLAY: "Want to Play",
  BACKLOG: "Backlog",
  SHELVED: "Shelved",
};

const STATUS_COLORS: Record<CompletionStatus, string> = {
  PLAYING: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  BEATEN: "bg-primary/20 text-primary border-primary/30",
  COMPLETED: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
  DROPPED: "bg-red-500/20 text-red-400 border-red-500/30",
  WANT_TO_PLAY: "bg-purple-500/20 text-purple-400 border-purple-500/30",
  BACKLOG: "bg-orange-500/20 text-orange-400 border-orange-500/30",
  SHELVED: "bg-gray-500/20 text-gray-400 border-gray-500/30",
};

// ---- Main page ----

export default async function GamePage({ params }: GamePageProps) {
  const { slug } = await params;

  // Parallel data fetching: game data + auth session
  const [game, session] = await Promise.all([
    getOrSyncGame(slug),
    auth(),
  ]);

  if (!game) notFound();

  const userId = session?.user?.id ?? null;

  // Parallel: user log + game stats + reviews + user's review + full relations + achievements
  const [userLog, stats, recentReviews, userReview, userLists, listIdsWithGame, featuredInLists, gameWithRelations, userAchievements, userPlatformAccounts] = await Promise.all([
    userId ? getUserGameLog(userId, game.id) : null,
    getGameStats(game.id),
    getGameReviews(game.id, { limit: 5, sort: "popular" }),
    userId ? getUserGameReview(userId, game.id) : null,
    userId ? getUserLists(userId, { includePrivate: true, limit: 50 }) : Promise.resolve([]),
    userId ? getListIdsContainingGame(userId, game.id) : Promise.resolve([]),
    getListsByGame(game.id, 5),
    prisma.game.findUnique({
      where: { id: game.id },
      include: {
        genres: { include: { genre: true } },
        platforms: { include: { platform: true } },
        developers: { include: { company: true } },
        publishers: { include: { company: true } },
        themes: { include: { theme: true } },
      },
    }),
    userId ? getAllUserAchievementsForGame(userId, game.id) : Promise.resolve([]),
    userId ? getUserPlatformAccounts(userId) : Promise.resolve([]),
  ]);

  const releaseYear = game.releaseDate
    ? new Date(game.releaseDate).getFullYear()
    : null;

  // Collect all genres/platforms/companies from relations
  // Type assertions handle the case where Prisma client types aren't generated yet
  const genres = ((gameWithRelations?.genres ?? []) as Array<{ genre: { id: number; name: string; slug: string } }>).map((r) => r.genre);
  const platforms = ((gameWithRelations?.platforms ?? []) as Array<{ platform: { id: number; name: string; slug: string; abbreviation: string | null } }>).map((r) => r.platform);
  const developers = ((gameWithRelations?.developers ?? []) as Array<{ company: { id: number; name: string; slug: string } }>).map((r) => r.company);
  const publishers = ((gameWithRelations?.publishers ?? []) as Array<{ company: { id: number; name: string; slug: string } }>).map((r) => r.company);

  // Similar games — Phase 2: query from local DB using shared genres/franchises
  const similarGames: Array<{
    id: string;
    slug: string;
    title: string;
    coverUrl: string | null;
    releaseDate: Date | null;
    avgRating: number | null;
    ratingCount: number;
  }> = [];

  const logModalGame = {
    id: game.id,
    slug: game.slug,
    title: game.title,
    coverUrl: game.coverUrl,
  };

  return (
    <>
      {/* ---- Hero Section ---- */}
      <section className="relative w-full overflow-hidden">
        {/* Background art */}
        <div className="absolute inset-0 z-0">
          {game.backgroundUrl ? (
            <Image
              src={game.backgroundUrl}
              alt=""
              fill
              sizes="100vw"
              className="object-cover object-top"
              priority
              unoptimized
            />
          ) : game.coverUrl ? (
            <Image
              src={game.coverUrl}
              alt=""
              fill
              sizes="100vw"
              className="object-cover object-center scale-110 blur-md"
              priority
              unoptimized
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-card via-background to-background" />
          )}
          {/* Gradient overlay */}
          <div className="hero-gradient absolute inset-0" />
          <div className="absolute inset-0 bg-background/40" />
        </div>

        {/* Hero content */}
        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 md:py-16">
          <div className="flex flex-col sm:flex-row gap-6 md:gap-8 items-start">
            {/* Cover art */}
            <div className="shrink-0">
              <div className="relative w-36 md:w-48 overflow-hidden rounded-xl border border-border/50 shadow-2xl cover-aspect bg-muted"
                style={{ height: "calc(var(--tw-aspect-h, 4) / 3 * 100%)" }}
              >
                <div className="relative" style={{ width: "100%", paddingBottom: "133.33%" }}>
                  <div className="absolute inset-0">
                    {game.coverUrl ? (
                      <Image
                        src={game.coverUrl}
                        alt={`${game.title} cover`}
                        fill
                        sizes="(max-width: 640px) 144px, 192px"
                        className="object-cover"
                        priority
                        unoptimized
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center bg-muted text-muted-foreground text-sm">
                        No cover
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Info */}
            <div className="flex flex-col gap-4 min-w-0 flex-1">
              {/* Title + year */}
              <div>
                <h1 className="text-2xl md:text-4xl font-bold leading-tight text-foreground">
                  {game.title}
                </h1>
                {releaseYear && (
                  <div className="flex items-center gap-1.5 mt-1 text-muted-foreground text-sm">
                    <CalendarIcon className="size-3.5" />
                    <span>{releaseYear}</span>
                  </div>
                )}
              </div>

              {/* Genres */}
              {genres.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {genres.map((genre) => (
                    <Badge key={genre.id} variant="tertiary" className="text-xs">
                      {genre.name}
                    </Badge>
                  ))}
                </div>
              )}

              {/* Platforms */}
              {platforms.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {platforms.map((platform) => (
                    <Badge key={platform.id} variant="outline" className="text-xs">
                      {platform.abbreviation ?? platform.name}
                    </Badge>
                  ))}
                </div>
              )}

              {/* Developers / Publishers */}
              {(developers.length > 0 || publishers.length > 0) && (
                <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                  {developers.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <BuildingIcon className="size-3.5 shrink-0" />
                      <span className="text-foreground/70">Dev:</span>
                      <span>{developers.map((d) => d.name).join(", ")}</span>
                    </div>
                  )}
                  {publishers.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <BuildingIcon className="size-3.5 shrink-0" />
                      <span className="text-foreground/70">Pub:</span>
                      <span>{publishers.map((p) => p.name).join(", ")}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Ratings row */}
              <div className="flex flex-wrap items-center gap-4">
                {/* IGDB rating */}
                {game.igdbRating !== null && (
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
                      IGDB
                    </span>
                    <div className="flex items-center gap-1">
                      <StarIcon className="size-4 fill-yellow-400 text-yellow-400" />
                      <span className="text-sm font-semibold">
                        {(game.igdbRating / 20).toFixed(1)}
                      </span>
                      <span className="text-xs text-muted-foreground">/5</span>
                    </div>
                  </div>
                )}

                {/* Savepoint community rating */}
                {game.avgRating !== null ? (
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
                      Savepoint
                    </span>
                    <div className="flex items-center gap-1.5">
                      <StarRatingDisplay rating={game.avgRating} size="sm" showText />
                      <span className="text-xs text-muted-foreground">
                        ({game.ratingCount.toLocaleString()})
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
                      Savepoint
                    </span>
                    <span className="text-sm text-muted-foreground">Not yet rated</span>
                  </div>
                )}

                {/* Community stats */}
                <div className="flex items-center gap-1 text-sm text-muted-foreground">
                  <UsersIcon className="size-3.5" />
                  <span>{stats.logCount.toLocaleString()} logged</span>
                </div>
              </div>

              {/* User's current log state + action */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {userLog ? (
                  <>
                    <span
                      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${
                        STATUS_COLORS[userLog.status as CompletionStatus] ?? ""
                      }`}
                    >
                      {STATUS_LABELS[userLog.status as CompletionStatus]}
                    </span>
                    {userLog.rating !== null && (
                      <StarRatingDisplay rating={userLog.rating} size="sm" showText />
                    )}
                    {userLog.playtimeMinutes !== null && (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <ClockIcon className="size-3" />
                        {Math.floor(userLog.playtimeMinutes / 60)}h{" "}
                        {userLog.playtimeMinutes % 60}m
                      </span>
                    )}
                    <LogModal
                      game={logModalGame}
                      existingLog={{
                        id: userLog.id,
                        status: userLog.status,
                        rating: userLog.rating,
                        playtimeMinutes: userLog.playtimeMinutes,
                        notes: userLog.notes,
                        isPrivate: userLog.isPrivate,
                        startDate: userLog.startDate,
                        endDate: userLog.endDate,
                        platformIds: userLog.platforms.map((p) => p.platformId),
                      }}
                      existingReview={userReview ? {
                        id: userReview.id,
                        body: userReview.body,
                        rating: userReview.rating,
                        hasSpoilers: userReview.hasSpoilers,
                        isPrivate: userReview.isPrivate,
                      } as ExistingReview : null}
                    />
                    {userLists.length > 0 && (
                      <AddToListButton
                        gameId={game.id}
                        gameTitle={game.title}
                        initialListIdsWithGame={listIdsWithGame}
                        userLists={userLists.map((l) => ({ id: l.id, title: l.title, _count: l._count }))}
                      />
                    )}
                  </>
                ) : (
                  <>
                    {userId ? (
                      <>
                        <LogModal game={logModalGame} existingLog={null} />
                        {userLists.length > 0 && (
                          <AddToListButton
                            gameId={game.id}
                            gameTitle={game.title}
                            initialListIdsWithGame={listIdsWithGame}
                            userLists={userLists.map((l) => ({ id: l.id, title: l.title, _count: l._count }))}
                          />
                        )}
                      </>
                    ) : (
                      <Link
                        href="/login"
                        className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
                      >
                        Sign in to log
                      </Link>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---- Page body ---- */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col lg:flex-row gap-10">
          {/* Main column */}
          <div className="flex-1 min-w-0 flex flex-col gap-10">
            {/* Summary */}
            {game.summary && (
              <section>
                <h2 className="text-lg font-semibold mb-3">About</h2>
                <p className="text-muted-foreground leading-relaxed text-sm md:text-base">
                  {game.summary}
                </p>
              </section>
            )}

            {/* Reviews */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <PenLineIcon className="size-5 text-muted-foreground" />
                  Reviews
                  {stats.reviewCount > 0 && (
                    <span className="text-sm font-normal text-muted-foreground">
                      ({stats.reviewCount.toLocaleString()})
                    </span>
                  )}
                </h2>

                {/* Write / View review button */}
                {userId ? (
                  <Link
                    href={`/games/${game.slug}/reviews`}
                    className="flex items-center gap-1.5 text-sm text-primary hover:underline"
                  >
                    <PlusIcon className="size-4" />
                    {userReview ? "Edit your review" : "Write a review"}
                  </Link>
                ) : (
                  <Link
                    href="/login"
                    className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Sign in to review
                  </Link>
                )}
              </div>

              {recentReviews.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-8 text-center">
                  <p className="text-muted-foreground text-sm">
                    No reviews yet. Be the first to write one!
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {recentReviews.map((review) => (
                    <ReviewCard
                      key={review.id}
                      review={review}
                      isAuthenticated={!!userId}
                      viewerLiked={false}
                    />
                  ))}
                  {stats.reviewCount > 5 && (
                    <Link
                      href={`/games/${game.slug}/reviews`}
                      className="text-sm text-primary hover:underline text-center py-2"
                    >
                      View all {stats.reviewCount} reviews →
                    </Link>
                  )}
                </div>
              )}
            </section>
            {/* Achievements — shown when user has linked accounts and game has achievements */}
            {userId && userAchievements.length > 0 && (() => {
              const platforms = Array.from(new Set(userAchievements.map((a) => a.platform))) as ExternalPlatform[];
              return (
                <section>
                  <h2 className="text-lg font-semibold mb-4">Your achievements</h2>
                  <div className="flex flex-col gap-6">
                    {platforms.map((platform) => (
                      <AchievementGrid
                        key={platform}
                        achievements={userAchievements.filter((a) => a.platform === platform)}
                        platform={platform}
                      />
                    ))}
                  </div>
                </section>
              );
            })()}

            {/* Prompt to link account if logged in and game has no achievements yet */}
            {userId && userAchievements.length === 0 && userPlatformAccounts.length === 0 && (
              <section className="rounded-lg border border-dashed border-border p-6 text-center">
                <p className="text-sm font-medium">Track your achievements here</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Link your Steam, PlayStation, or Xbox account in settings to sync achievements.
                </p>
                <a
                  href="/settings/accounts"
                  className="inline-flex items-center gap-1 mt-3 text-xs text-primary hover:underline"
                >
                  Link accounts →
                </a>
              </section>
            )}
          </div>

          {/* Sidebar */}
          <aside className="w-full lg:w-64 flex-none flex flex-col gap-6">
            {/* Game info */}
            <div className="rounded-lg border border-border bg-card p-4 flex flex-col gap-3 text-sm">
              <h3 className="font-semibold text-foreground">Details</h3>

              {releaseYear && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Released</span>
                  <span>{releaseYear}</span>
                </div>
              )}

              {genres.length > 0 && (
                <div className="flex flex-col gap-1">
                  <span className="text-muted-foreground">Genres</span>
                  <div className="flex flex-wrap gap-1">
                    {genres.map((g) => (
                      <Badge key={g.id} variant="tertiary" className="text-xs">
                        {g.name}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {developers.length > 0 && (
                <div className="flex flex-col gap-1">
                  <span className="text-muted-foreground">Developer</span>
                  <span className="text-foreground">
                    {developers.map((d) => d.name).join(", ")}
                  </span>
                </div>
              )}

              {publishers.length > 0 && (
                <div className="flex flex-col gap-1">
                  <span className="text-muted-foreground">Publisher</span>
                  <span className="text-foreground">
                    {publishers.map((p) => p.name).join(", ")}
                  </span>
                </div>
              )}

              {platforms.length > 0 && (
                <div className="flex flex-col gap-1">
                  <span className="text-muted-foreground">Platforms</span>
                  <div className="flex flex-wrap gap-1">
                    {platforms.map((p) => (
                      <Badge key={p.id} variant="outline" className="text-xs">
                        {p.abbreviation ?? p.name}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Rating histogram */}
            {game.ratingCount > 0 && (
              <div className="rounded-lg border border-border bg-card p-4">
                <h3 className="font-semibold text-foreground mb-3">Rating distribution</h3>
                <RatingHistogram
                  histogram={game.ratingHistogram as Record<string, number> | null}
                  totalCount={game.ratingCount}
                  avgRating={game.avgRating}
                />
              </div>
            )}

            {/* Achievement progress */}
            {userId && userAchievements.length > 0 && (() => {
              const earned = userAchievements.filter((a) => a.earned).length;
              const total = userAchievements.length;
              return (
                <div className="rounded-lg border border-border bg-card p-4">
                  <h3 className="font-semibold text-foreground mb-3 text-sm">Achievements</h3>
                  <AchievementProgress earned={earned} total={total} />
                </div>
              );
            })()}

            {/* Lists featuring this game */}
            {featuredInLists.length > 0 && (
              <div className="rounded-lg border border-border bg-card p-4">
                <h3 className="font-semibold text-foreground mb-3 text-sm">Featured in lists</h3>
                <div className="flex flex-col gap-2">
                  {featuredInLists.map((list) => {
                    const listOwner = list.user.displayName ?? list.user.name ?? list.user.username ?? "User";
                    return (
                      <Link
                        key={list.id}
                        href={`/lists/${list.id}`}
                        className="group flex items-start justify-between gap-2 text-sm hover:text-primary transition-colors"
                      >
                        <span className="min-w-0">
                          <span className="line-clamp-2 group-hover:text-primary transition-colors">
                            {list.title}
                          </span>
                          <span className="block text-xs text-muted-foreground">by {listOwner}</span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {list._count.entries}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Similar games */}
            {similarGames.length > 0 && (
              <div className="rounded-lg border border-border bg-card p-4">
                <h3 className="font-semibold text-foreground mb-3">Similar games</h3>
                <div className="flex flex-col gap-3">
                  {similarGames.map((sg) => (
                    <GameCard key={sg.id} game={sg} size="sm" />
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </>
  );
}
