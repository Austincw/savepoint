"use client";

import { useState } from "react";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { toast } from "sonner";
import { commentsApi } from "@/lib/comments-client";
import type { VoteValue } from "@/lib/comments";

interface CommentVoteProps {
  commentId: string;
  initialScore: number;
  initialVote: VoteValue;
  isOwn: boolean;
  isAuthenticated: boolean;
  downvotesEnabled: boolean;
}

export function CommentVote({
  commentId,
  initialScore,
  initialVote,
  isOwn,
  isAuthenticated,
  downvotesEnabled,
}: CommentVoteProps) {
  const [score, setScore] = useState(initialScore);
  const [vote, setVote] = useState<VoteValue>(initialVote);
  const [busy, setBusy] = useState(false);

  async function cast(clicked: 1 | -1) {
    if (!isAuthenticated) {
      toast.error("Sign in to vote.");
      return;
    }
    if (busy) return;

    // Clicking your current vote again removes it
    const next: VoteValue = vote === clicked ? 0 : clicked;
    const before = { score, vote };

    setBusy(true);
    setScore(score + (next - vote)); // optimistic
    setVote(next);

    const result = await commentsApi.vote(commentId, next);
    if (result.ok) {
      setScore(result.data.score);
      setVote(result.data.myVote);
    } else {
      setScore(before.score);
      setVote(before.vote);
      toast.error(result.error);
    }
    setBusy(false);
  }

  const locked = isOwn;
  const base = "rounded p-0.5 transition-colors disabled:opacity-40";

  return (
    <div className="flex items-center gap-0.5" aria-label="Comment score">
      <button
        type="button"
        onClick={() => cast(1)}
        disabled={locked || busy}
        aria-label="Upvote"
        aria-pressed={vote === 1}
        className={`${base} ${vote === 1 ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
      >
        <ChevronUpIcon className="size-4" />
      </button>
      <span
        className={`min-w-4 text-center text-xs tabular-nums ${
          score > 0 ? "text-foreground" : score < 0 ? "text-red-400" : "text-muted-foreground"
        }`}
      >
        {score > 0 ? `+${score}` : score}
      </span>
      {downvotesEnabled && (
        <button
          type="button"
          onClick={() => cast(-1)}
          disabled={locked || busy}
          aria-label="Downvote"
          aria-pressed={vote === -1}
          className={`${base} ${vote === -1 ? "text-red-400" : "text-muted-foreground hover:text-foreground"}`}
        >
          <ChevronDownIcon className="size-4" />
        </button>
      )}
    </div>
  );
}
