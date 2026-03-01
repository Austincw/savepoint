"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PenLineIcon, EyeOffIcon, AlertTriangleIcon } from "lucide-react";
import { createReview, deleteReview } from "@/server/actions/post-review";
import { StarRatingInput } from "@/components/rating/star-rating-input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

interface ReviewEditorProps {
  gameId: string;
  gameSlug: string;
  /** Pre-populated values for edit mode */
  existingReview?: {
    id: string;
    body: string;
    rating: number | null;
    hasSpoilers: boolean;
    isPrivate: boolean;
  } | null;
  onClose?: () => void;
}

const MIN_CHARS = 10;
const MAX_CHARS = 10000;

export function ReviewEditor({
  gameId,
  gameSlug,
  existingReview,
  onClose,
}: ReviewEditorProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isDeletePending, startDeleteTransition] = useTransition();

  const [body, setBody] = useState(existingReview?.body ?? "");
  const [rating, setRating] = useState<number | null>(existingReview?.rating ?? null);
  const [hasSpoilers, setHasSpoilers] = useState(existingReview?.hasSpoilers ?? false);
  const [isPrivate, setIsPrivate] = useState(existingReview?.isPrivate ?? false);

  const charCount = body.length;
  const isValid = charCount >= MIN_CHARS && charCount <= MAX_CHARS;

  const handleSubmit = () => {
    if (!isValid) return;

    startTransition(async () => {
      const result = await createReview({
        gameId,
        gameSlug,
        body: body.trim(),
        rating: rating ?? undefined,
        hasSpoilers,
        isPrivate,
      });

      if (result.success) {
        toast.success(existingReview ? "Review updated!" : "Review posted!");
        router.refresh();
        onClose?.();
      } else {
        toast.error(result.error ?? "Failed to post review.");
      }
    });
  };

  const handleDelete = () => {
    if (!existingReview) return;
    startDeleteTransition(async () => {
      const result = await deleteReview(existingReview.id);
      if (result.success) {
        toast.success("Review deleted.");
        router.refresh();
        onClose?.();
      } else {
        toast.error(result.error ?? "Failed to delete review.");
      }
    });
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Rating */}
      <div className="flex flex-col gap-1.5">
        <Label className="text-sm font-medium text-foreground">Your rating</Label>
        <StarRatingInput value={rating} onChange={setRating} size="lg" />
        <p className="text-xs text-muted-foreground">Optional — rate without reviewing</p>
      </div>

      {/* Review body */}
      <div className="flex flex-col gap-1.5">
        <Label className="text-sm font-medium text-foreground flex items-center gap-1.5">
          <PenLineIcon className="size-3.5 text-muted-foreground" />
          Review
        </Label>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={6}
          maxLength={MAX_CHARS}
          placeholder="Write your thoughts about this game…"
          className="w-full resize-none rounded-md border border-input bg-transparent px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
        />
        <div className="flex items-center justify-between">
          <span
            className={`text-xs ${
              charCount < MIN_CHARS && charCount > 0
                ? "text-destructive"
                : charCount > MAX_CHARS * 0.9
                ? "text-yellow-500"
                : "text-muted-foreground"
            }`}
          >
            {charCount < MIN_CHARS && charCount > 0 && `${MIN_CHARS - charCount} more chars needed · `}
            {charCount}/{MAX_CHARS.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Toggles row */}
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 cursor-pointer select-none text-sm text-muted-foreground hover:text-foreground transition-colors">
          <input
            type="checkbox"
            checked={hasSpoilers}
            onChange={(e) => setHasSpoilers(e.target.checked)}
            className="size-4 accent-primary rounded"
          />
          <AlertTriangleIcon className="size-3.5 shrink-0" />
          Contains spoilers
        </label>

        <label className="flex items-center gap-2 cursor-pointer select-none text-sm text-muted-foreground hover:text-foreground transition-colors">
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(e) => setIsPrivate(e.target.checked)}
            className="size-4 accent-primary rounded"
          />
          <EyeOffIcon className="size-3.5 shrink-0" />
          Private
        </label>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-between gap-3 pt-1 border-t border-border">
        {/* Delete (edit mode only) */}
        {existingReview && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleDelete}
            disabled={isDeletePending || isPending}
            className="text-destructive hover:text-destructive hover:bg-destructive/10"
          >
            {isDeletePending ? "Deleting…" : "Delete review"}
          </Button>
        )}

        <div className="flex items-center gap-2 ml-auto">
          {onClose && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              disabled={isPending}
            >
              Cancel
            </Button>
          )}
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={!isValid || isPending}
            className="min-w-24"
          >
            {isPending ? (
              <span className="flex items-center gap-2">
                <span className="size-3.5 rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground animate-spin" />
                {existingReview ? "Updating…" : "Posting…"}
              </span>
            ) : existingReview ? (
              "Update review"
            ) : (
              "Post review"
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
