"use client";

import { useState } from "react";
import { toast } from "sonner";
import { MentionTextarea } from "@/components/mention-textarea";
import { Button } from "@/components/ui/button";
import { commentsApi } from "@/lib/comments-client";
import { COMMENT_MAX_LENGTH, type ApiComment } from "@/lib/comments";

interface CommentComposerProps {
  reviewId: string;
  parentId?: string;
  placeholder?: string;
  initialText?: string;
  autoFocus?: boolean;
  submitLabel?: string;
  onPosted: (comment: ApiComment) => void;
  onCancel?: () => void;
}

export function CommentComposer({
  reviewId,
  parentId,
  placeholder = "Add a comment…",
  initialText = "",
  autoFocus = false,
  submitLabel = "Comment",
  onPosted,
  onCancel,
}: CommentComposerProps) {
  const [text, setText] = useState(initialText);
  const [busy, setBusy] = useState(false);
  const [spoiler, setSpoiler] = useState(false);

  const trimmed = text.trim();
  const tooLong = trimmed.length > COMMENT_MAX_LENGTH;
  const canSubmit = trimmed.length > 0 && !tooLong && !busy;

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    const result = await commentsApi.create(reviewId, trimmed, parentId, spoiler);
    setBusy(false);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setText("");
    setSpoiler(false);
    onPosted(result.data.data);
  }

  return (
    <div className="flex flex-col gap-2">
      <MentionTextarea
        value={text}
        onValueChange={setText}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder={placeholder}
        aria-label={parentId ? "Write a reply" : "Write a comment"}
        autoFocus={autoFocus}
        rows={parentId ? 2 : 3}
        disabled={busy}
        className="w-full resize-y rounded-lg border border-input bg-card px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      />
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={spoiler}
              onChange={(e) => setSpoiler(e.target.checked)}
              disabled={busy}
              className="size-3.5 accent-primary"
            />
            Contains spoilers
          </label>
          <span className={`text-xs tabular-nums ${tooLong ? "text-red-400" : "text-muted-foreground"}`}>
            {trimmed.length}/{COMMENT_MAX_LENGTH}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {onCancel && (
            <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
          )}
          <Button type="button" size="sm" onClick={submit} disabled={!canSubmit}>
            {busy ? "Posting…" : submitLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
