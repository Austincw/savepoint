"use client";

import { useState } from "react";
import { FollowButton } from "./follow-button";
import { UserSafetyMenu } from "@/components/safety/user-safety-menu";

interface ProfileActionsProps {
  userId: string;
  username: string;
  initialFollowing: boolean;
  initialBlocked: boolean;
  initialMuted: boolean;
}

// Follow button plus the "…" menu (report, mute, block) on someone else's profile
export function ProfileActions({
  userId,
  username,
  initialFollowing,
  initialBlocked,
  initialMuted,
}: ProfileActionsProps) {
  const [blocked, setBlocked] = useState(initialBlocked);

  return (
    <div className="flex items-center gap-1.5">
      {blocked ? (
        <span className="rounded-md border border-border px-3 py-1.5 text-sm text-muted-foreground">Blocked</span>
      ) : (
        <FollowButton targetUserId={userId} initialFollowing={initialFollowing} targetUsername={username} />
      )}
      <UserSafetyMenu
        username={username}
        report={{ type: "USER", id: userId }}
        initialBlocked={initialBlocked}
        initialMuted={initialMuted}
        onChange={(state) => setBlocked(state.blocked)}
      />
    </div>
  );
}
