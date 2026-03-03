import { cn } from "@/lib/utils";

interface AchievementProgressProps {
  earned: number;
  total: number;
  showLabel?: boolean;
  className?: string;
}

export function AchievementProgress({
  earned,
  total,
  showLabel = true,
  className,
}: AchievementProgressProps) {
  if (total === 0) return null;

  const pct = Math.round((earned / total) * 100);

  return (
    <div className={cn("space-y-1", className)}>
      {showLabel && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Achievements</span>
          <span className="font-medium text-foreground">
            {earned} / {total}
          </span>
        </div>
      )}
      <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all",
            pct === 100 ? "bg-amber-500" : "bg-primary"
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      {pct === 100 && (
        <p className="text-xs text-amber-500 font-medium">Platinum / 100%</p>
      )}
    </div>
  );
}
