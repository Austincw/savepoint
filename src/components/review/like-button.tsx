"use client";

import { useState, useTransition } from "react";
import { HeartIcon } from "lucide-react";
import { toast } from "sonner";
import { toggleReviewLike } from "@/server/actions/post-review";
import { useRouter } from "next/navigation";

interface LikeButtonProps {
  reviewId: string;
  initialCount: number;
  initialLiked: boolean;
  isAuthenticated: boolean;
}

export function LikeButton({
  reviewId,
  initialCount,
  initialLiked,
  isAuthenticated,
}: LikeButtonProps) {
  const router = useRouter();
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [isPending, startTransition] = useTransition();

  const handleClick = () => {
    if (!isAuthenticated) {
      toast.error("Sign in to like reviews.");
      return;
    }

    // Optimistic update
    const optimisticLiked = !liked;
    setLiked(optimisticLiked);
    setCount((c) => c + (optimisticLiked ? 1 : -1));

    startTransition(async () => {
      const result = await toggleReviewLike(reviewId);
      if (!result.success) {
        // Revert on error
        setLiked(liked);
        setCount(initialCount);
        toast.error(result.error ?? "Failed to update.");
      } else {
        router.refresh();
      }
    });
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      aria-label={liked ? "Unlike review" : "Like review"}
      aria-pressed={liked}
      className={`flex items-center gap-1 text-xs transition-colors disabled:opacity-50 ${
        liked
          ? "text-red-400 hover:text-red-300"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      <HeartIcon
        className="size-3.5"
        fill={liked ? "currentColor" : "none"}
        strokeWidth={liked ? 0 : 1.5}
      />
      <span>{count}</span>
    </button>
  );
}
