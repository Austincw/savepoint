import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import {
  getUserByUsername,
  getUserStats,
  isFollowing,
  getUserGameLogs,
  getUserReviews,
} from "@/server/queries/users";
import { FollowButton } from "@/components/profile/follow-button";
import { ReviewCard } from "@/components/review/review-card";
import { ListCard } from "@/components/list/list-card";
import { ListEditor } from "@/components/list/list-editor";
import { StarRatingDisplay } from "@/components/rating/star-rating-display";
import { getUserLists } from "@/server/queries/lists";
import { GameCard } from "@/components/game/game-card";
import {
  CalendarIcon,
  GamepadIcon,
  PenLineIcon,
  UsersIcon,
  ClockIcon,
  MapPinIcon,
  LinkIcon,
  StarIcon,
} from "lucide-react";

// ISR: revalidate every 5 minutes — profile pages change often with activity
export const revalidate = 300;

interface ProfilePageProps {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ tab?: string }>;
}

export async function generateMetadata({ params }: ProfilePageProps): Promise<Metadata> {
  const { username } = await params;
  const [user, stats] = await Promise.all([
    getUserByUsername(username),
    getUserStats(username).catch(() => null),
  ]);

  if (!user) return { title: "User Not Found" };

  const displayName = user.displayName ?? user.name ?? user.username ?? "User";
  const subtitle =
    user.bio ??
    (stats
      ? `${stats.gamesLogged} games logged on Savepoint.`
      : `${displayName}'s game library on Savepoint.`);

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://savepoint.app";
  const ogParams = new URLSearchParams({
    title: `${displayName} (@${username})`,
    subtitle,
    type: "profile",
  });
  const ogImageUrl = `${appUrl}/api/og?${ogParams.toString()}`;

  return {
    title: `${displayName} (@${username}) — Savepoint`,
    description: subtitle,
    openGraph: {
      title: `${displayName} on Savepoint`,
      description: subtitle,
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: displayName }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${displayName} on Savepoint`,
      description: subtitle,
      images: [ogImageUrl],
    },
  };
}

// ---- Status config ----
const STATUS_LABELS: Record<string, string> = {
  PLAYING: "Playing",
  BEATEN: "Beaten",
  COMPLETED: "Completed",
  DROPPED: "Dropped",
  WANT_TO_PLAY: "Want to Play",
  BACKLOG: "Backlog",
  SHELVED: "Shelved",
};

const STATUS_COLORS: Record<string, string> = {
  PLAYING: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  BEATEN: "bg-primary/20 text-primary border-primary/30",
  COMPLETED: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
  DROPPED: "bg-red-500/20 text-red-400 border-red-500/30",
  WANT_TO_PLAY: "bg-purple-500/20 text-purple-400 border-purple-500/30",
  BACKLOG: "bg-orange-500/20 text-orange-400 border-orange-500/30",
  SHELVED: "bg-gray-500/20 text-gray-400 border-gray-500/30",
};

// ---- Tab types ----
type ProfileTab = "logs" | "reviews" | "lists" | "activity";
const VALID_TABS: ProfileTab[] = ["logs", "reviews", "lists", "activity"];

function isValidTab(t: string | undefined): t is ProfileTab {
  return VALID_TABS.includes(t as ProfileTab);
}

// ---- Helpers ----
function formatPlaytime(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function joinedDate(createdAt: Date): string {
  return new Date(createdAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
  });
}

// ---- Main page ----
export default async function ProfilePage({ params, searchParams }: ProfilePageProps) {
  const { username } = await params;
  const { tab: rawTab } = await searchParams;
  const activeTab: ProfileTab = isValidTab(rawTab) ? rawTab : "logs";

  const [user, session] = await Promise.all([
    getUserByUsername(username),
    auth(),
  ]);

  if (!user) notFound();

  const viewerId = session?.user?.id ?? null;
  const isOwnProfile = viewerId === user.id;

  // Parallel: stats + follow status + tab content
  const [stats, viewerFollows] = await Promise.all([
    getUserStats(user.id),
    !isOwnProfile && viewerId ? isFollowing(viewerId, user.id) : Promise.resolve(false),
  ]);

  // Tab-specific data fetching
  const [gameLogs, reviews, lists] = await Promise.all([
    activeTab === "logs" ? getUserGameLogs(user.id, { limit: 24 }) : Promise.resolve([]),
    activeTab === "reviews" ? getUserReviews(user.id, { limit: 20 }) : Promise.resolve([]),
    activeTab === "lists"
      ? getUserLists(user.id, { includePrivate: isOwnProfile, limit: 20 })
      : Promise.resolve([]),
  ]);

  const avatarSrc = user.avatarUrl ?? user.image;
  const displayName = user.displayName ?? user.name ?? user.username ?? "User";

  return (
    <>
      {/* ---- Profile header ---- */}
      <div className="border-b border-border">
        {/* Header image */}
        <div className="relative w-full h-32 sm:h-44 bg-gradient-to-br from-primary/20 via-card to-card overflow-hidden">
          {user.headerUrl && (
            <Image
              src={user.headerUrl}
              alt=""
              fill
              sizes="100vw"
              className="object-cover object-center"
              priority
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-background/80 to-transparent" />
        </div>

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-end gap-4 -mt-12 sm:-mt-16 pb-4">
            {/* Avatar */}
            <div className="relative size-20 sm:size-28 shrink-0 overflow-hidden rounded-full border-4 border-background bg-muted shadow-xl">
              {avatarSrc ? (
                <Image
                  src={avatarSrc}
                  alt={displayName}
                  fill
                  sizes="(max-width: 640px) 80px, 112px"
                  className="object-cover"
                  priority
                />
              ) : (
                <div className="flex size-full items-center justify-center bg-primary/20 text-primary text-2xl font-bold">
                  {displayName.slice(0, 2).toUpperCase()}
                </div>
              )}
            </div>

            {/* Name + actions */}
            <div className="flex flex-1 min-w-0 items-end justify-between gap-3 pb-1">
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold text-foreground truncate">
                  {displayName}
                </h1>
                <p className="text-sm text-muted-foreground">@{user.username}</p>
              </div>

              {/* Follow / Edit */}
              <div className="flex items-center gap-2 shrink-0">
                {isOwnProfile ? (
                  <Link
                    href="/settings/profile"
                    className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                  >
                    Edit profile
                  </Link>
                ) : viewerId ? (
                  <FollowButton
                    targetUserId={user.id}
                    initialFollowing={viewerFollows}
                    targetUsername={user.username ?? ""}
                  />
                ) : (
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
                  >
                    Follow
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* Bio + meta */}
          <div className="flex flex-col gap-3 pb-4">
            {user.bio && (
              <p className="text-sm text-foreground/80 max-w-xl leading-relaxed">{user.bio}</p>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
              {user.location && (
                <span className="flex items-center gap-1">
                  <MapPinIcon className="size-3.5" />
                  {user.location}
                </span>
              )}
              {user.website && (
                <a
                  href={user.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 hover:text-primary transition-colors"
                >
                  <LinkIcon className="size-3.5" />
                  {user.website.replace(/^https?:\/\//, "")}
                </a>
              )}
              <span className="flex items-center gap-1">
                <CalendarIcon className="size-3.5" />
                Joined {joinedDate(user.createdAt)}
              </span>
            </div>
          </div>

          {/* Stats bar */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pb-4 text-sm">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <GamepadIcon className="size-4" />
              <span className="font-semibold text-foreground">
                {stats.gamesLogged.toLocaleString()}
              </span>
              Games
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <PenLineIcon className="size-4" />
              <span className="font-semibold text-foreground">
                {stats.reviewsWritten.toLocaleString()}
              </span>
              Reviews
            </div>
            <Link
              href={`/users/${username}/followers`}
              className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
            >
              <UsersIcon className="size-4" />
              <span className="font-semibold text-foreground">
                {stats.followerCount.toLocaleString()}
              </span>
              Followers
            </Link>
            <Link
              href={`/users/${username}/following`}
              className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
            >
              <UsersIcon className="size-4" />
              <span className="font-semibold text-foreground">
                {stats.followingCount.toLocaleString()}
              </span>
              Following
            </Link>
            {stats.totalPlaytimeMinutes > 0 && (
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <ClockIcon className="size-4" />
                <span className="font-semibold text-foreground">
                  {formatPlaytime(stats.totalPlaytimeMinutes)}
                </span>
                played
              </div>
            )}
            {stats.avgRating !== null && (
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <StarIcon className="size-4 fill-yellow-400 text-yellow-400" />
                <span className="font-semibold text-foreground">
                  {stats.avgRating.toFixed(2)}
                </span>
                avg rating
              </div>
            )}
          </div>

          {/* Tab nav */}
          <nav className="flex items-center gap-1 -mb-px">
            {VALID_TABS.map((tab) => (
              <Link
                key={tab}
                href={`/users/${username}?tab=${tab}`}
                className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors capitalize ${
                  activeTab === tab
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
                }`}
              >
                {tab}
              </Link>
            ))}
            <Link
              href={`/users/${username}/achievements`}
              className="px-4 py-2 text-sm font-medium border-b-2 border-transparent text-muted-foreground hover:text-foreground hover:border-border transition-colors"
            >
              Achievements
            </Link>
          </nav>
        </div>
      </div>

      {/* ---- Tab content ---- */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
        {/* ---- LOGS tab ---- */}
        {activeTab === "logs" && (
          <>
            {gameLogs.length === 0 ? (
              <EmptyState icon={<GamepadIcon className="size-10 text-muted-foreground/30" />}>
                {isOwnProfile
                  ? "You haven't logged any games yet."
                  : `${displayName} hasn't logged any games yet.`}
              </EmptyState>
            ) : (
              <div className="flex flex-wrap gap-5">
                {gameLogs.slice(0, 24).map((log) => {
                  const game = log.game as {
                    id: string;
                    slug: string;
                    title: string;
                    coverUrl: string | null;
                    releaseDate: Date | null;
                    avgRating: number | null;
                    ratingCount: number;
                    platforms: Array<{ platform: { name: string; abbreviation: string | null; slug: string } }>;
                  };

                  return (
                    <div key={log.id} className="relative group/log">
                      <GameCard game={game} size="sm" />
                      {/* Status badge overlay */}
                      <div className="absolute top-1 right-1 opacity-0 group-hover/log:opacity-100 transition-opacity">
                        <span
                          className={`inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[10px] font-medium ${
                            STATUS_COLORS[log.status] ?? ""
                          }`}
                        >
                          {STATUS_LABELS[log.status] ?? log.status}
                        </span>
                      </div>
                      {/* User rating overlay */}
                      {log.rating !== null && (
                        <div className="absolute bottom-10 left-0 right-0 opacity-0 group-hover/log:opacity-100 transition-opacity flex justify-center">
                          <span className="inline-flex items-center gap-0.5 rounded-sm bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-yellow-400 backdrop-blur-sm">
                            ★ {log.rating.toFixed(1)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ---- REVIEWS tab ---- */}
        {activeTab === "reviews" && (
          <>
            {reviews.length === 0 ? (
              <EmptyState icon={<PenLineIcon className="size-10 text-muted-foreground/30" />}>
                {isOwnProfile
                  ? "You haven't written any reviews yet."
                  : `${displayName} hasn't written any reviews yet.`}
              </EmptyState>
            ) : (
              <div className="flex flex-col gap-4 max-w-2xl">
                {reviews.slice(0, 20).map((review) => (
                  <ReviewCard
                    key={review.id}
                    review={{
                      ...review,
                      // Attach the current user's identity to the review for display
                      user: {
                        id: user.id,
                        username: user.username,
                        displayName: user.displayName,
                        name: user.name,
                        avatarUrl: user.avatarUrl,
                        image: user.image,
                      },
                    }}
                    isAuthenticated={!!viewerId}
                    viewerLiked={false}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {/* ---- LISTS tab ---- */}
        {activeTab === "lists" && (
          <>
            {isOwnProfile && (
              <div className="flex justify-end mb-4">
                <ListEditor />
              </div>
            )}
            {lists.length === 0 ? (
              <EmptyState icon={<GamepadIcon className="size-10 text-muted-foreground/30" />}>
                {isOwnProfile
                  ? "You haven't created any lists yet."
                  : `${displayName} hasn't created any public lists yet.`}
              </EmptyState>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-5">
                {lists.slice(0, 20).map((list) => (
                  <ListCard key={list.id} list={list} showCreator={false} />
                ))}
              </div>
            )}
          </>
        )}

        {/* ---- ACTIVITY tab ---- */}
        {activeTab === "activity" && (
          <EmptyState icon={<StarRatingDisplay rating={3.5} size="lg" />}>
            Activity history coming in a future update.
          </EmptyState>
        )}
      </div>
    </>
  );
}

// ---- Empty state helper ----
function EmptyState({
  children,
  icon,
}: {
  children: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-20 text-center">
      {icon && <div className="opacity-60">{icon}</div>}
      <p className="text-muted-foreground text-sm max-w-sm">{children}</p>
    </div>
  );
}
