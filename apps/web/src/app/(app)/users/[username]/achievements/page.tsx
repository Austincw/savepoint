import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeftIcon, TrophyIcon } from "lucide-react";
import { auth } from "@/lib/auth";
import { getUserByUsername } from "@/server/queries/users";
import { getUserAchievementsPage } from "@/server/queries/platform-accounts";
import type { ExternalPlatform } from "@/lib/db";

interface AchievementsPageProps {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ platform?: string }>;
}

export async function generateMetadata({ params }: AchievementsPageProps): Promise<Metadata> {
  const { username } = await params;
  const user = await getUserByUsername(username);
  if (!user) return { title: "User Not Found" };
  const name = user.displayName ?? user.name ?? username;
  return { title: `${name}'s Achievements — Savepoint` };
}

const PLATFORM_FILTERS = ["ALL", "STEAM", "PSN", "XBOX"] as const;
const PLATFORM_LABELS: Record<string, string> = {
  ALL: "All",
  STEAM: "Steam",
  PSN: "PlayStation",
  XBOX: "Xbox",
};

export default async function UserAchievementsPage({
  params,
  searchParams,
}: AchievementsPageProps) {
  const [{ username }, { platform: platformParam }] = await Promise.all([
    params,
    searchParams,
  ]);

  const [user, session] = await Promise.all([getUserByUsername(username), auth()]);
  if (!user) notFound();
  const isOwnProfile = session?.user?.id === user.id;

  const platformFilter =
    platformParam && ["STEAM", "PSN", "XBOX"].includes(platformParam.toUpperCase())
      ? (platformParam.toUpperCase() as ExternalPlatform)
      : undefined;

  const { data: achievements, hasMore } = await getUserAchievementsPage(user.id, {
    platform: platformFilter,
    limit: 48,
    viewerIsOwner: isOwnProfile,
  });

  const displayName = user.displayName ?? user.name ?? username;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">
      {/* Header */}
      <div>
        <Link
          href={`/users/${username}`}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-4"
        >
          <ArrowLeftIcon className="size-4" />
          Back to {displayName}
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <TrophyIcon className="size-6 text-primary" />
            Achievements
          </h1>
          <span className="text-sm text-muted-foreground">
            {achievements.length}
            {hasMore ? "+" : ""} earned
          </span>
        </div>
      </div>

      {/* Platform filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {PLATFORM_FILTERS.map((p) => {
          const isActive =
            p === "ALL" ? !platformFilter : platformFilter === p;
          const href =
            p === "ALL"
              ? `/users/${username}/achievements`
              : `/users/${username}/achievements?platform=${p.toLowerCase()}`;

          return (
            <Link
              key={p}
              href={href}
              className={`px-4 py-1.5 rounded-full border text-sm font-medium transition-colors ${
                isActive
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:text-foreground hover:bg-accent"
              }`}
            >
              {PLATFORM_LABELS[p]}
            </Link>
          );
        })}
      </div>

      {/* Achievements grid */}
      {achievements.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-border bg-card/40 px-6 py-16 text-center">
          <TrophyIcon className="size-12 text-muted-foreground/30" />
          <p className="text-muted-foreground text-sm">
            {platformFilter
              ? `No ${PLATFORM_LABELS[platformFilter]} achievements earned yet.`
              : "No achievements earned yet."}
          </p>
          {isOwnProfile && (
            <Link
              href="/settings/accounts"
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              Link a platform account
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {achievements.map((ua) => (
            <Link
              key={ua.id}
              href={`/games/${ua.achievement.game.slug}`}
              className="flex items-start gap-3 rounded-lg border border-border bg-card p-4 hover:bg-accent transition-colors"
            >
              {/* Achievement icon */}
              <div className="w-12 h-12 shrink-0 rounded-lg overflow-hidden bg-muted flex items-center justify-center">
                {ua.achievement.iconUrl ? (
                  <Image
                    src={ua.achievement.iconUrl}
                    alt={ua.achievement.title}
                    width={48}
                    height={48}
                    className="object-cover"
                    unoptimized
                  />
                ) : (
                  <span className="text-xs text-muted-foreground">
                    {ua.achievement.platform.charAt(0)}
                  </span>
                )}
              </div>

              {/* Info */}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">{ua.achievement.title}</p>
                <p className="text-xs text-muted-foreground truncate mt-0.5">
                  {ua.achievement.game.title}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {ua.earnedAt.toLocaleDateString()}
                  {ua.achievement.isRare && (
                    <span className="ml-1 text-amber-500">· Rare</span>
                  )}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}

      {hasMore && (
        <p className="text-center text-sm text-muted-foreground">
          Showing first 48 achievements. Pagination coming soon.
        </p>
      )}
    </div>
  );
}
