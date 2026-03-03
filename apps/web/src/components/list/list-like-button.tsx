"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { HeartIcon } from "lucide-react";
import { toggleListLike } from "@/server/actions/lists";

interface ListLikeButtonProps {
  listId: string;
  initialCount: number;
  initialLiked: boolean;
  isAuthenticated: boolean;
}

export function ListLikeButton({
  listId,
  initialCount,
  initialLiked,
  isAuthenticated,
}: ListLikeButtonProps) {
  const router = useRouter();
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [isPending, startTransition] = useTransition();

  const handleClick = () => {
    if (!isAuthenticated) {
      toast.error("Sign in to like lists.");
      return;
    }

    const next = !liked;
    setLiked(next);
    setCount((c) => c + (next ? 1 : -1));

    startTransition(async () => {
      const result = await toggleListLike(listId);
      if (!result.success) {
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
      aria-label={liked ? "Unlike list" : "Like list"}
      aria-pressed={liked}
      className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-all disabled:opacity-50 ${
        liked
          ? "border-red-500/40 bg-red-500/10 text-red-400 hover:bg-red-500/20"
          : "border-border text-muted-foreground hover:text-foreground hover:bg-accent"
      }`}
    >
      <HeartIcon
        className="size-4"
        fill={liked ? "currentColor" : "none"}
        strokeWidth={liked ? 0 : 1.5}
      />
      {count > 0 && <span>{count}</span>}
      {liked ? "Liked" : "Like"}
    </button>
  );
}
