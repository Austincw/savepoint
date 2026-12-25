// Server-compatible review card.
// LikeButton is the only client island — everything else renders on the server.

import Image from "next/image";
import Link from "next/link";
import { MessageCircleIcon } from "lucide-react";
import { commentsEnabled } from "@/lib/feature-flags";
import { StarRatingDisplay } from "@/components/rating/star-rating-display";
import type { MentionRow } from "@/lib/mentions";
import { MentionText } from "@/components/mention-text";
import { LikeButton } from "./like-button";

export interface ReviewCardUser {
  id: string;
  username: string | null;
  displayName: string | null;
  name: string | null;
  avatarUrl: string | null;
  image: string | null;
}

export interface ReviewCardData {
  id: string;
  body: string;
  rating: number | null;
  hasSpoilers: boolean;
  publishedAt: Date | string | null;
  user: ReviewCardUser;
  _count: { likes: number; comments: number };
  // Recognised @names in the body (as loaded with MENTIONS_SELECT)
  mentions?: MentionRow[];
  // Optional: supplied on game detail page to show which game a review is for
  game?: {
    id: string;
    slug: string;
    title: string;
    coverUrl: string | null;
  } | null;
}

interface ReviewCardProps {
  review: ReviewCardData;
  /** Whether the current viewer has already liked this review */
  viewerLiked?: boolean;
  /** Whether the current viewer is authenticated (controls like affordance) */
  isAuthenticated?: boolean;
  /** Show spoiler reveal toggle (default true) */
  showSpoilerToggle?: boolean;
  /** Hide the link to the comments (used on the review page itself) */
  hideCommentsLink?: boolean;
}

export function ReviewCard({
  review,
  viewerLiked = false,
  isAuthenticated = false,
  showSpoilerToggle = true,
  hideCommentsLink = false,
}: ReviewCardProps) {
  const displayName =
    review.user.displayName ?? review.user.name ?? review.user.username ?? "User";
  const username = review.user.username;
  const avatarSrc = review.user.avatarUrl ?? review.user.image;

  const date = review.publishedAt
    ? new Date(review.publishedAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : null;

  return (
    <article className="group rounded-xl border border-border bg-card p-4 flex flex-col gap-3 hover:border-border/70 transition-colors">
      {/* Author row */}
      <div className="flex items-start justify-between gap-3">
        <Link
          href={username ? `/users/${username}` : "#"}
          className="flex items-center gap-2.5 min-w-0 group/author"
        >
          <div className="relative size-9 shrink-0 overflow-hidden rounded-full bg-muted">
            {avatarSrc ? (
              <Image
                src={avatarSrc}
                alt={displayName}
                fill
                sizes="36px"
                className="object-cover"
              />
            ) : (
              <div className="flex size-full items-center justify-center text-xs font-semibold text-muted-foreground">
                {displayName.slice(0, 2).toUpperCase()}
              </div>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium group-hover/author:text-primary transition-colors truncate">
              {displayName}
            </p>
            {username && (
              <p className="text-xs text-muted-foreground truncate">@{username}</p>
            )}
          </div>
        </Link>

        <div className="flex items-center gap-2 shrink-0">
          {review.rating !== null && (
            <StarRatingDisplay rating={review.rating} size="sm" showText />
          )}
          {date && (
            <time
              dateTime={new Date(review.publishedAt!).toISOString()}
              className="text-xs text-muted-foreground"
            >
              {date}
            </time>
          )}
        </div>
      </div>

      {/* Review body — spoiler blur on hover-reveal */}
      {review.hasSpoilers && showSpoilerToggle ? (
        <details className="group/spoiler">
          <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground select-none list-none flex items-center gap-1.5 transition-colors mb-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-muted/60 px-2 py-0.5">
              ⚠ Spoilers — click to reveal
            </span>
          </summary>
          <p className="text-sm text-foreground/90 leading-relaxed"><MentionText text={review.body} mentions={review.mentions} /></p>
        </details>
      ) : (
        <p className="text-sm text-foreground/90 leading-relaxed line-clamp-4"><MentionText text={review.body} mentions={review.mentions} /></p>
      )}

      {/* Optional: game link (shown on profile/feed, hidden on game page) */}
      {review.game && (
        <Link
          href={`/games/${review.game.slug}`}
          className="text-xs text-primary hover:underline w-fit"
        >
          {review.game.title}
        </Link>
      )}

      {/* Footer: likes + comments */}
      <div className="flex items-center gap-4 pt-0.5">
        {/* Client island for optimistic like toggle */}
        <LikeButton
          reviewId={review.id}
          initialCount={review._count.likes}
          initialLiked={viewerLiked}
          isAuthenticated={isAuthenticated}
        />

        {commentsEnabled() && !hideCommentsLink && (
          <Link
            href={`/reviews/${review.id}#comments-heading`}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <MessageCircleIcon className="size-3.5" strokeWidth={1.5} />
            {review._count.comments > 0
              ? `${review._count.comments} comment${review._count.comments !== 1 ? "s" : ""}`
              : "Comment"}
          </Link>
        )}
      </div>
    </article>
  );
}
