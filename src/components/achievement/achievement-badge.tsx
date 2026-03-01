import Image from "next/image";
import { cn } from "@/lib/utils";
import type { ExternalPlatform } from "@/lib/db";

interface AchievementBadgeProps {
  title: string;
  iconUrl: string | null;
  platform: ExternalPlatform;
  isRare?: boolean;
  earned?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function AchievementBadge({
  title,
  iconUrl,
  platform,
  isRare = false,
  earned = false,
  size = "md",
  className,
}: AchievementBadgeProps) {
  const iconSize = size === "sm" ? 32 : size === "md" ? 48 : 64;

  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-lg p-2 transition-colors",
        earned
          ? "bg-muted/60 hover:bg-muted"
          : "bg-muted/20 hover:bg-muted/40 opacity-50",
        className
      )}
      title={title}
    >
      {/* Icon */}
      <div
        className={cn(
          "relative shrink-0 rounded overflow-hidden bg-muted",
          size === "sm" ? "w-8 h-8" : size === "md" ? "w-12 h-12" : "w-16 h-16"
        )}
      >
        {iconUrl ? (
          <Image
            src={iconUrl}
            alt={title}
            width={iconSize}
            height={iconSize}
            className={cn("object-cover", !earned && "grayscale")}
            unoptimized
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-muted-foreground text-xs">
            <PlatformIcon platform={platform} />
          </div>
        )}

        {/* Rare indicator */}
        {isRare && earned && (
          <div className="absolute top-0 right-0 w-3 h-3 bg-amber-500 rounded-bl-sm" />
        )}
      </div>

      {/* Title — only shown in md/lg */}
      {size !== "sm" && (
        <span
          className={cn(
            "text-sm font-medium leading-tight line-clamp-2",
            !earned && "text-muted-foreground"
          )}
        >
          {title}
        </span>
      )}
    </div>
  );
}

function PlatformIcon({ platform }: { platform: ExternalPlatform }) {
  if (platform === "STEAM") return <span className="text-[10px]">Steam</span>;
  if (platform === "PSN") return <span className="text-[10px]">PSN</span>;
  return <span className="text-[10px]">Xbox</span>;
}
