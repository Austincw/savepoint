"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { UserPlusIcon, UserMinusIcon, Loader2Icon } from "lucide-react";
import { toggleFollow } from "@/server/actions/follow-user";
import { Button } from "@/components/ui/button";

interface FollowButtonProps {
  targetUserId: string;
  initialFollowing: boolean;
  targetUsername: string;
}

export function FollowButton({
  targetUserId,
  initialFollowing,
  targetUsername,
}: FollowButtonProps) {
  const router = useRouter();
  const [following, setFollowing] = useState(initialFollowing);
  const [isPending, startTransition] = useTransition();
  const [isHovered, setIsHovered] = useState(false);

  const handleClick = () => {
    startTransition(async () => {
      const result = await toggleFollow(targetUserId);
      if (!result.success) {
        toast.error(result.error ?? "Something went wrong.");
        return;
      }
      setFollowing(result.data.following);
      toast.success(
        result.data.following
          ? `Following @${targetUsername}`
          : `Unfollowed @${targetUsername}`
      );
      router.refresh();
    });
  };

  // Following state shows "Unfollow" on hover
  const label = following
    ? isHovered
      ? "Unfollow"
      : "Following"
    : "Follow";

  const Icon = isPending
    ? Loader2Icon
    : following && isHovered
    ? UserMinusIcon
    : following
    ? null
    : UserPlusIcon;

  return (
    <Button
      onClick={handleClick}
      disabled={isPending}
      variant={following ? "outline" : "default"}
      size="sm"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`min-w-24 transition-all ${
        following && isHovered
          ? "border-destructive/50 text-destructive hover:bg-destructive/10"
          : ""
      }`}
    >
      {Icon && (
        <Icon
          className={`size-3.5 ${isPending ? "animate-spin" : ""}`}
        />
      )}
      {label}
    </Button>
  );
}
