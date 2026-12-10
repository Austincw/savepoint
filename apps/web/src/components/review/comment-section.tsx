"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { commentsApi, type CommentPage } from "@/lib/comments-client";
import type { ApiComment } from "@/lib/comments";
import { CommentComposer } from "./comment-composer";
import { CommentThread } from "./comment-thread";

interface CommentSectionProps {
  reviewId: string;
  initial: CommentPage;
  isAuthenticated: boolean;
  downvotesEnabled: boolean;
}

function mergeById(existing: ApiComment[], incoming: ApiComment[]) {
  const seen = new Set(existing.map((c) => c.id));
  return [...existing, ...incoming.filter((c) => !seen.has(c.id))];
}

export function CommentSection({
  reviewId,
  initial,
  isAuthenticated,
  downvotesEnabled,
}: CommentSectionProps) {
  const [comments, setComments] = useState(initial.data);
  const [nextCursor, setNextCursor] = useState(initial.nextCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  // People the viewer just blocked or muted: their comments vanish without a reload
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const visible = comments.filter((c) => !c.author?.username || !hidden.has(c.author.username));

  async function loadMore() {
    setLoadingMore(true);
    const result = await commentsApi.list(reviewId, nextCursor);
    setLoadingMore(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setComments((prev) => mergeById(prev, result.data.data));
    setNextCursor(result.data.nextCursor);
  }

  return (
    <section aria-labelledby="comments-heading" className="flex flex-col gap-5">
      <h2 id="comments-heading" className="text-lg font-semibold">
        Comments
      </h2>

      {isAuthenticated ? (
        <CommentComposer
          reviewId={reviewId}
          onPosted={(comment) => setComments((prev) => mergeById([comment], prev))}
        />
      ) : (
        <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          <Link
            href={`/login?callbackUrl=${encodeURIComponent(`/reviews/${reviewId}`)}`}
            className="font-medium text-primary hover:underline"
          >
            Sign in
          </Link>{" "}
          to join the conversation.
        </div>
      )}

      {visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">No comments yet. Be the first to say something.</p>
      ) : (
        <div className="flex flex-col gap-5">
          {visible.map((comment) => (
            <CommentThread
              key={comment.id}
              comment={comment}
              reviewId={reviewId}
              isAuthenticated={isAuthenticated}
              downvotesEnabled={downvotesEnabled}
              onRemoved={(id) => setComments((prev) => prev.filter((c) => c.id !== id))}
              hiddenUsernames={hidden}
              onUserHidden={(username) => setHidden((prev) => new Set(prev).add(username))}
            />
          ))}
        </div>
      )}

      {nextCursor && (
        <Button type="button" variant="outline" size="sm" onClick={loadMore} disabled={loadingMore} className="w-fit">
          {loadingMore ? "Loading…" : "Load more comments"}
        </Button>
      )}
    </section>
  );
}
