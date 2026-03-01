"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { GamepadIcon, ClockIcon, EyeOffIcon, PenLineIcon, ChevronDownIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { StarRatingInput } from "@/components/rating/star-rating-input";
import { logGame } from "@/server/actions/log-game";
import { createReview } from "@/server/actions/post-review";

// ---- Types ----

export interface LogModalGame {
  id: string;
  slug: string;
  title: string;
  coverUrl: string | null;
}

/**
 * Subset of the GameLog Prisma model used by this component.
 * Mirrors the fields from @/generated/prisma GameLog without
 * requiring the Prisma client to be generated at type-check time.
 */
export interface ExistingLog {
  id: string;
  status: string;
  rating: number | null;
  playtimeMinutes: number | null;
  notes: string | null;
  isPrivate: boolean;
  startDate: Date | null;
  endDate: Date | null;
  platformIds: number[];
}

export interface ExistingReview {
  id: string;
  body: string;
  rating: number | null;
  hasSpoilers: boolean;
  isPrivate: boolean;
}

export interface LogModalProps {
  game: LogModalGame;
  existingLog?: ExistingLog | null;
  existingReview?: ExistingReview | null;
  /** If provided, the trigger element. Otherwise a default "Log this game" button is shown. */
  trigger?: React.ReactNode;
}

// ---- Status options ----

const STATUS_OPTIONS = [
  { value: "PLAYING", label: "Playing" },
  { value: "BEATEN", label: "Beaten" },
  { value: "COMPLETED", label: "Completed (100%)" },
  { value: "DROPPED", label: "Dropped" },
  { value: "WANT_TO_PLAY", label: "Want to Play" },
  { value: "BACKLOG", label: "Backlog" },
  { value: "SHELVED", label: "Shelved" },
] as const;

type StatusValue = (typeof STATUS_OPTIONS)[number]["value"];

// ---- Platform options ----

const PLATFORM_OPTIONS = [
  { id: 6, label: "PC / Steam", slug: "win" },
  { id: 49, label: "Xbox Series X|S", slug: "series-x" },
  { id: 48, label: "Xbox One", slug: "xboxone" },
  { id: 167, label: "PlayStation 5", slug: "ps5" },
  { id: 48, label: "PlayStation 4", slug: "ps4" },
  { id: 130, label: "Nintendo Switch", slug: "switch" },
  { id: 41, label: "iOS", slug: "ios" },
  { id: 34, label: "Android", slug: "android" },
] as const;

// ---- Component ----

export function LogModal({ game, existingLog, existingReview, trigger }: LogModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Form state
  const [status, setStatus] = useState<StatusValue>(
    (existingLog?.status as StatusValue | undefined) ?? "PLAYING"
  );
  const [rating, setRating] = useState<number | null>(existingLog?.rating ?? null);
  const [playtimeHours, setPlaytimeHours] = useState<string>(
    existingLog?.playtimeMinutes
      ? Math.floor(existingLog.playtimeMinutes / 60).toString()
      : ""
  );
  const [playtimeMinutes, setPlaytimeMinutes] = useState<string>(
    existingLog?.playtimeMinutes
      ? (existingLog.playtimeMinutes % 60).toString()
      : ""
  );
  const [selectedPlatforms, setSelectedPlatforms] = useState<number[]>(existingLog?.platformIds ?? []);
  const [showReview, setShowReview] = useState(!!existingReview);
  const [reviewText, setReviewText] = useState(existingReview?.body ?? "");
  const [isPrivate, setIsPrivate] = useState(existingLog?.isPrivate ?? false);

  const togglePlatform = (id: number) => {
    setSelectedPlatforms((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const totalPlaytimeMinutes = (): number | null => {
    const h = parseInt(playtimeHours, 10) || 0;
    const m = parseInt(playtimeMinutes, 10) || 0;
    const total = h * 60 + m;
    return total > 0 ? total : null;
  };

  const handleSubmit = () => {
    startTransition(async () => {
      // Save the log first
      const logResult = await logGame({
        gameId: game.id,
        gameSlug: game.slug,
        status,
        rating: rating ?? undefined,
        playtimeMinutes: totalPlaytimeMinutes() ?? undefined,
        isPrivate,
        platformIds: selectedPlatforms.length > 0 ? selectedPlatforms : undefined,
      });

      if (!logResult.success) {
        toast.error(logResult.error ?? "Something went wrong.");
        return;
      }

      // Only upsert the review if the text actually changed — avoids re-bumping
      // the review activity in the feed every time the user tweaks playtime/rating
      const trimmedReview = reviewText.trim();
      const reviewChanged = trimmedReview !== (existingReview?.body?.trim() ?? "");
      if (showReview && trimmedReview.length >= 1 && reviewChanged) {
        const reviewResult = await createReview({
          gameId: game.id,
          gameSlug: game.slug,
          body: trimmedReview,
          rating: rating ?? undefined,
          hasSpoilers: false,
          isPrivate,
        });
        if (!reviewResult.success) {
          // Log saved but review failed — still show partial success
          toast.warning("Log saved, but review could not be posted.");
          setOpen(false);
          router.refresh();
          return;
        }
      }

      toast.success(existingLog ? "Log updated!" : "Game logged!");
      setOpen(false);
      router.refresh();
    });
  };

  const defaultTrigger = (
    <Button size="lg" className="w-full sm:w-auto">
      <GamepadIcon className="size-4" />
      {existingLog ? "Update log" : "Log this game"}
    </Button>
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger ?? defaultTrigger}</DialogTrigger>

      <DialogContent className="bg-card border-border max-w-lg w-full max-h-[90vh] overflow-y-auto thin-scrollbar p-0">
        {/* Header with game cover */}
        <div className="flex items-center gap-4 p-5 border-b border-border">
          {/* Cover thumbnail */}
          <div className="relative size-16 shrink-0 overflow-hidden rounded-md border border-border/50 bg-muted">
            {game.coverUrl ? (
              <Image
                src={game.coverUrl}
                alt={`${game.title} cover`}
                fill
                sizes="64px"
                className="object-cover"
                unoptimized
              />
            ) : (
              <div className="flex size-full items-center justify-center">
                <GamepadIcon className="size-7 text-muted-foreground/40" />
              </div>
            )}
          </div>

          <DialogHeader className="flex-1 min-w-0">
            <DialogTitle className="text-base font-semibold truncate">
              {game.title}
            </DialogTitle>
            <p className="text-xs text-muted-foreground mt-0.5">
              {existingLog ? "Update your log" : "Add to your collection"}
            </p>
          </DialogHeader>
        </div>

        {/* Form body */}
        <div className="flex flex-col gap-5 p-5">
          {/* Status */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="log-status" className="text-sm font-medium">
              Status
            </Label>
            <Select
              value={status}
              onValueChange={(v) => setStatus(v as StatusValue)}
            >
              <SelectTrigger id="log-status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Rating */}
          <div className="flex flex-col gap-1.5">
            <Label className="text-sm font-medium">Rating</Label>
            <StarRatingInput value={rating} onChange={setRating} size="lg" />
            <p className="text-xs text-muted-foreground">
              Tap a star to rate, tap again to clear
            </p>
          </div>

          {/* Playtime */}
          <div className="flex flex-col gap-1.5">
            <Label className="text-sm font-medium flex items-center gap-1.5">
              <ClockIcon className="size-3.5 text-muted-foreground" />
              Playtime
            </Label>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Input
                  type="number"
                  min={0}
                  max={9999}
                  placeholder="0"
                  value={playtimeHours}
                  onChange={(e) => setPlaytimeHours(e.target.value)}
                  className="w-20 pr-8 text-right"
                  aria-label="Hours"
                />
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  h
                </span>
              </div>
              <div className="relative">
                <Input
                  type="number"
                  min={0}
                  max={59}
                  placeholder="0"
                  value={playtimeMinutes}
                  onChange={(e) => setPlaytimeMinutes(e.target.value)}
                  className="w-20 pr-8 text-right"
                  aria-label="Minutes"
                />
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  m
                </span>
              </div>
            </div>
          </div>

          {/* Platform played on */}
          <div className="flex flex-col gap-2">
            <Label className="text-sm font-medium">Platform played on</Label>
            <div className="flex flex-wrap gap-2">
              {PLATFORM_OPTIONS.map((platform) => {
                const selected = selectedPlatforms.includes(platform.id);
                return (
                  <button
                    key={platform.slug}
                    type="button"
                    onClick={() => togglePlatform(platform.id)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-all ${
                      selected
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-transparent text-muted-foreground hover:border-border/80 hover:text-foreground"
                    }`}
                    aria-pressed={selected}
                  >
                    {platform.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Add review toggle */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setShowReview((v) => !v)}
              className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors w-fit"
            >
              <PenLineIcon className="size-3.5" />
              {showReview ? "Hide review" : "Add a review"}
              <ChevronDownIcon
                className={`size-3.5 transition-transform ${showReview ? "rotate-180" : ""}`}
              />
            </button>

            {showReview && (
              <textarea
                rows={4}
                placeholder="Write your thoughts about this game…"
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                maxLength={2000}
                className="w-full resize-none rounded-md border border-input bg-transparent px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
              />
            )}
            {showReview && (
              <p className="text-xs text-muted-foreground text-right">
                {reviewText.length}/2000
              </p>
            )}
          </div>

          {/* Private checkbox */}
          <label className="flex items-center gap-2.5 cursor-pointer w-fit">
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              className="size-4 accent-primary"
            />
            <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <EyeOffIcon className="size-3.5" />
              Private log (only visible to you)
            </span>
          </label>
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-end gap-3 px-5 pb-5 pt-0">
          <Button
            variant="ghost"
            onClick={() => setOpen(false)}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={isPending}
            className="min-w-24"
          >
            {isPending ? (
              <span className="flex items-center gap-2">
                <span className="size-3.5 rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground animate-spin" />
                Saving…
              </span>
            ) : existingLog ? (
              "Update"
            ) : (
              "Save log"
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
