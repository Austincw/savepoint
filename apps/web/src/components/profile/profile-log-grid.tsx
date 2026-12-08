"use client";

import { useState, useTransition } from "react";
import { LockIcon } from "lucide-react";
import { toast } from "sonner";
import { GameCard } from "@/components/game/game-card";
import { Button } from "@/components/ui/button";
import { loadProfileLogs } from "@/server/actions/profile-logs";
import type { getUserGameLogs } from "@/server/queries/users";

type ProfileLog = Awaited<ReturnType<typeof getUserGameLogs>>[number];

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

interface ProfileLogGridProps {
  userId: string;
  initialLogs: ProfileLog[];
  initialCursor: string | null;
}

export function ProfileLogGrid({ userId, initialLogs, initialCursor }: ProfileLogGridProps) {
  const [older, setOlder] = useState<ProfileLog[]>([]);
  const [cursor, setCursor] = useState(initialCursor);
  const [isPending, startTransition] = useTransition();

  const loadMore = () => {
    if (!cursor) return;
    startTransition(async () => {
      try {
        const page = await loadProfileLogs({ userId, cursor });
        setOlder((previous) => [...previous, ...page.items]);
        setCursor(page.nextCursor);
      } catch {
        toast.error("Couldn't load more games. Please try again.");
      }
    });
  };

  return (
    <>
      <div className="flex flex-wrap items-start gap-5">
        {[...initialLogs, ...older].map((log) => (
          <div key={log.id} className="relative group/log">
            {/* Show the platforms this user played on, not every platform the game is on */}
            <GameCard game={{ ...log.game, platforms: log.platforms }} size="sm" />
            {log.isPrivate && (
              <span className="absolute top-1 left-1 inline-flex items-center gap-1 rounded-sm bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
                <LockIcon className="size-3" />
                Private
              </span>
            )}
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
              <div className="absolute top-32 left-0 right-0 opacity-0 group-hover/log:opacity-100 transition-opacity flex justify-center">
                <span className="inline-flex items-center gap-0.5 rounded-sm bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-yellow-400 backdrop-blur-sm">
                  ★ {log.rating.toFixed(1)}
                </span>
              </div>
            )}
          </div>
        ))}
      </div>
      {cursor && (
        <div className="mt-8 flex justify-center">
          <Button variant="outline" onClick={loadMore} disabled={isPending}>
            {isPending ? "Loading…" : "Load more"}
          </Button>
        </div>
      )}
    </>
  );
}
