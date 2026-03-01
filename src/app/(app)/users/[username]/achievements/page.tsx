import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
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

  const user = await getUserByUsername(username);
  if (!user) notFound();

  const platformFilter =
    platformParam && ["STEAM", "PSN", "XBOX"].includes(platformParam.toUpperCase())
      ? (platformParam.toUpperCase() as ExternalPlatform)
      : undefined;

  const { data: achievements, hasMore } = await getUserAchievementsPage(user.id, {
    platform: platformFilter,
    limit: 48,
  });

  const displayName = user.displayName ?? user.name ?? username;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <Link
            href={`/users/${username}`}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            ← {displayName}
          </Link>
          <h1 className="text-xl font-bold mt-1">Achievements</h1>
        </div>
        <span className="text-sm text-muted-foreground">
          {achievements.length}
          {hasMore ? "+" : ""} earned
        </span>
      </div>

      {/* Platform filter tabs */}
      <div className="flex gap-1 flex-wrap">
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
              className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              {PLATFORM_LABELS[p]}
            </Link>
          );
        })}
      </div>

      {/* Achievements grid */}
      {achievements.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center">
          <p className="text-muted-foreground text-sm">
            {platformFilter
              ? `No ${PLATFORM_LABELS[platformFilter]} achievements earned yet.`
              : "No achievements earned yet. Link a platform account to sync achievements."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {achievements.map((ua) => (
            <Link
              key={ua.id}
              href={`/games/${ua.achievement.game.slug}`}
              className="flex items-start gap-3 rounded-lg border border-border p-3 hover:bg-muted/40 transition-colors"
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
