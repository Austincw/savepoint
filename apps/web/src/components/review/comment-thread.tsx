"use client";

import { useState } from "react";
import { toast } from "sonner";
import { commentsApi, cursorAfter } from "@/lib/comments-client";
import type { ApiComment } from "@/lib/comments";
import { CommentComposer } from "./comment-composer";
import { CommentItem } from "./comment-item";

interface CommentThreadProps {
  comment: ApiComment; // a top-level comment, with up to a few preview replies
  reviewId: string;
  isAuthenticated: boolean;
  downvotesEnabled: boolean;
  onRemoved: (commentId: string) => void;
  hiddenUsernames: ReadonlySet<string>;
  onUserHidden: (username: string) => void;
}

const byOldest = (a: ApiComment, b: ApiComment) => a.createdAt.localeCompare(b.createdAt);

function mergeReplies(existing: ApiComment[], incoming: ApiComment[]) {
  const seen = new Set(existing.map((r) => r.id));
  return [...existing, ...incoming.filter((r) => !seen.has(r.id))].sort(byOldest);
}

export function CommentThread({
  comment: initial,
  reviewId,
  isAuthenticated,
  downvotesEnabled,
  onRemoved,
  hiddenUsernames,
  onUserHidden,
}: CommentThreadProps) {
  const [comment, setComment] = useState(initial);
  const [replies, setReplies] = useState<ApiComment[]>(initial.replies ?? []);
  const [replyCount, setReplyCount] = useState(initial.replyCount);
  const [hasMore, setHasMore] = useState(initial.replyCount > (initial.replies?.length ?? 0));
  // Where "view more replies" continues from: the last reply the SERVER sent us.
  // Replies we posted ourselves don't move it, so nothing in between gets skipped.
  const [serverCursor, setServerCursor] = useState<string | null>(() => {
    const last = initial.replies?.[initial.replies.length - 1];
    return last ? cursorAfter(last.createdAt) : null;
  });
  const [loadingMore, setLoadingMore] = useState(false);
  const [composer, setComposer] = useState<{ parentId: string; initialText: string } | null>(null);

  function openReply(target: ApiComment) {
    const mention = target.id !== comment.id && target.author?.username ? `@${target.author.username} ` : "";
    setComposer({ parentId: target.id, initialText: mention });
  }

  function replyPosted(reply: ApiComment) {
    setReplies((prev) => mergeReplies(prev, [reply]));
    setReplyCount((n) => n + 1);
    setComposer(null);
  }

  function topLevelDeleted() {
    if (replyCount > 0) {
      // Keep the thread: show "[deleted]" with its replies underneath
      setComment({ ...comment, body: null, isDeleted: true, author: null, isMine: false, collapsed: false });
    } else {
      onRemoved(comment.id);
    }
  }

  function replyDeleted(reply: ApiComment) {
    setReplies((prev) => prev.filter((r) => r.id !== reply.id));
    setReplyCount((n) => Math.max(0, n - 1));
  }

  async function loadMore() {
    setLoadingMore(true);
    const result = await commentsApi.replies(comment.id, serverCursor);
    setLoadingMore(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setReplies((prev) => mergeReplies(prev, result.data.data));
    setServerCursor(result.data.nextCursor);
    setHasMore(result.data.nextCursor !== null);
  }

  const remaining = Math.max(0, replyCount - replies.length);

  return (
    <div className="flex flex-col gap-2">
      <CommentItem
        comment={comment}
        isAuthenticated={isAuthenticated}
        downvotesEnabled={downvotesEnabled}
        onReply={openReply}
        onDeleted={topLevelDeleted}
        onUserHidden={onUserHidden}
      />

      {(replies.length > 0 || hasMore || composer) && (
        <div className="ml-4 flex flex-col gap-3 border-l border-border pl-3 sm:ml-5">
          {replies
            .filter((reply) => !reply.author?.username || !hiddenUsernames.has(reply.author.username))
            .map((reply) => (
            <CommentItem
              key={reply.id}
              comment={reply}
              isReply
              isAuthenticated={isAuthenticated}
              downvotesEnabled={downvotesEnabled}
              onReply={openReply}
              onDeleted={replyDeleted}
              onUserHidden={onUserHidden}
            />
          ))}

          {hasMore && (
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              className="w-fit text-xs text-primary hover:underline disabled:opacity-50"
            >
              {loadingMore
                ? "Loading…"
                : remaining > 0
                  ? `View ${remaining} more repl${remaining === 1 ? "y" : "ies"}`
                  : "View more replies"}
            </button>
          )}

          {composer && (
            <CommentComposer
              key={composer.parentId}
              reviewId={reviewId}
              parentId={composer.parentId}
              initialText={composer.initialText}
              placeholder="Write a reply…"
              submitLabel="Reply"
              autoFocus
              onPosted={replyPosted}
              onCancel={() => setComposer(null)}
            />
          )}
        </div>
      )}
    </div>
  );
}
