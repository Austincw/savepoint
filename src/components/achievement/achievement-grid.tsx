import { AchievementBadge } from "./achievement-badge";
import { AchievementProgress } from "./achievement-progress";
import type { ExternalPlatform } from "@/lib/db";

interface Achievement {
  id: string;
  title: string;
  description: string | null;
  iconUrl: string | null;
  platform: ExternalPlatform;
  isRare: boolean;
  points: number | null;
  earned: boolean;
  earnedAt: Date | null;
}

interface AchievementGridProps {
  achievements: Achievement[];
  platform: ExternalPlatform;
  showProgress?: boolean;
}

const PLATFORM_LABELS: Record<ExternalPlatform, string> = {
  STEAM: "Steam Achievements",
  PSN: "PlayStation Trophies",
  XBOX: "Xbox Achievements",
};

export function AchievementGrid({
  achievements,
  platform,
  showProgress = true,
}: AchievementGridProps) {
  if (achievements.length === 0) return null;

  const earned = achievements.filter((a) => a.earned).length;
  const total = achievements.length;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{PLATFORM_LABELS[platform]}</h3>
        <span className="text-xs text-muted-foreground">
          {earned} / {total}
        </span>
      </div>

      {showProgress && <AchievementProgress earned={earned} total={total} showLabel={false} />}

      <div className="grid grid-cols-2 gap-1">
        {achievements.map((achievement) => (
          <div key={achievement.id} className="group relative" title={achievement.description ?? achievement.title}>
            <AchievementBadge
              title={achievement.title}
              iconUrl={achievement.iconUrl}
              platform={achievement.platform}
              isRare={achievement.isRare}
              earned={achievement.earned}
              size="sm"
              className="w-full"
            />
            {/* Tooltip on hover */}
            <div className="absolute bottom-full left-0 z-10 mb-1 hidden group-hover:block w-48 rounded-md bg-popover border border-border p-2 shadow-md text-xs">
              <p className="font-medium text-foreground">{achievement.title}</p>
              {achievement.description && (
                <p className="text-muted-foreground mt-0.5 line-clamp-3">
                  {achievement.description}
                </p>
              )}
              {achievement.earned && achievement.earnedAt && (
                <p className="text-emerald-500 mt-1">
                  Earned {achievement.earnedAt.toLocaleDateString()}
                </p>
              )}
              {achievement.isRare && (
                <p className="text-amber-500 mt-0.5">Rare achievement</p>
              )}
              {achievement.points != null && achievement.points > 0 && (
                <p className="text-muted-foreground mt-0.5">
                  {platform === "PSN"
                    ? ["", "Bronze", "Silver", "Gold", "Platinum"][achievement.points] ?? ""
                    : `${achievement.points} GS`}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
