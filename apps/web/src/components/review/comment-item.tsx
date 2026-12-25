"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { toast } from "sonner";
import { commentsApi } from "@/lib/comments-client";
import type { ApiComment } from "@/lib/comments";
import { UserSafetyMenu } from "@/components/safety/user-safety-menu";
import { MentionText } from "@/components/mention-text";
import { CommentVote } from "./comment-vote";

interface CommentItemProps {
  comment: ApiComment;
  isReply?: boolean;
  isAuthenticated: boolean;
  downvotesEnabled: boolean;
  onReply?: (comment: ApiComment) => void;
  onDeleted: (comment: ApiComment) => void;
  /** The viewer blocked or muted this comment's author: hide their comments */
  onUserHidden?: (username: string) => void;
}

export function CommentItem({
  comment,
  isReply = false,
  isAuthenticated,
  downvotesEnabled,
  onReply,
  onDeleted,
  onUserHidden,
}: CommentItemProps) {
  const [showCollapsed, setShowCollapsed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const author = comment.author;
  const name = author?.displayName ?? author?.username ?? "User";
  const date = new Date(comment.createdAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  async function remove() {
    setDeleting(true);
    const result = await commentsApi.remove(comment.id);
    setDeleting(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    onDeleted(comment);
  }

  if (comment.isDeleted) {
    return (
      <div id={`comment-${comment.id}`} className="scroll-mt-20 text-sm italic text-muted-foreground">
        [deleted]
      </div>
    );
  }

  const hidden = comment.collapsed && !showCollapsed;

  return (
    <div id={`comment-${comment.id}`} className="scroll-mt-20 flex gap-2.5">
      <div
        className={`relative shrink-0 overflow-hidden rounded-full bg-muted ${isReply ? "size-6" : "size-8"}`}
      >
        {author?.avatarUrl ? (
          <Image src={author.avatarUrl} alt={name} fill sizes="32px" className="object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center text-[10px] font-semibold text-muted-foreground">
            {name.slice(0, 2).toUpperCase()}
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 text-xs">
          {author?.username ? (
            <Link href={`/users/${author.username}`} className="font-medium text-sm hover:text-primary transition-colors">
              {name}
            </Link>
          ) : (
            <span className="font-medium text-sm">{name}</span>
          )}
          <time dateTime={comment.createdAt} suppressHydrationWarning className="text-muted-foreground">
            {date}
          </time>
        </div>

        {hidden ? (
          <button
            type="button"
            onClick={() => setShowCollapsed(true)}
            className="mt-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            Hidden because of its score. Show
          </button>
        ) : (
          comment.hasSpoilers && !revealed ? (
            <button
              type="button"
              onClick={() => setRevealed(true)}
              className="mt-1 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              ⚠ Spoiler: click to reveal
            </button>
          ) : (
            <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-foreground/90"><MentionText text={comment.body ?? ""} mentions={comment.mentions} /></p>
          )
        )}

        {!hidden && (
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <CommentVote
              commentId={comment.id}
              initialScore={comment.score}
              initialVote={comment.myVote}
              isOwn={comment.isMine}
              isAuthenticated={isAuthenticated}
              downvotesEnabled={downvotesEnabled}
            />

            {isAuthenticated && onReply && (
              <button
                type="button"
                onClick={() => onReply(comment)}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Reply
              </button>
            )}

            {isAuthenticated && !comment.isMine && author?.username && (
              <UserSafetyMenu
                size="sm"
                username={author.username}
                report={{ type: "COMMENT", id: comment.id }}
                onChange={(state) => {
                  if ((state.blocked || state.muted) && author.username) onUserHidden?.(author.username);
                }}
              />
            )}

            {comment.isMine &&
              (confirmingDelete ? (
                <span className="flex items-center gap-2 text-xs">
                  <span className="text-muted-foreground">Delete this comment?</span>
                  <button
                    type="button"
                    onClick={remove}
                    disabled={deleting}
                    className="font-medium text-red-400 hover:text-red-300 disabled:opacity-50"
                  >
                    {deleting ? "Deleting…" : "Yes, delete"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    disabled={deleting}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    Cancel
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="text-xs text-muted-foreground hover:text-red-400 transition-colors"
                >
                  Delete
                </button>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
