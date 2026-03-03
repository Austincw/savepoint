import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { getOrSyncGame } from "@/server/igdb/sync";
import { getGameReviews, getGameStats, getUserGameReview } from "@/server/queries/games";
import { ReviewCard } from "@/components/review/review-card";
import { ReviewEditor } from "@/components/review/review-editor";
import { StarRatingDisplay } from "@/components/rating/star-rating-display";
import { ArrowLeftIcon, PenLineIcon, GamepadIcon } from "lucide-react";

export const revalidate = 300;

// Sort options surfaced in the URL: ?sort=popular | ?sort=recent
type SortOption = "popular" | "recent";
const VALID_SORTS: SortOption[] = ["popular", "recent"];

function isValidSort(s: string | undefined): s is SortOption {
  return VALID_SORTS.includes(s as SortOption);
}

interface ReviewsPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ sort?: string }>;
}

export async function generateMetadata({ params }: ReviewsPageProps): Promise<Metadata> {
  const { slug } = await params;
  const game = await getOrSyncGame(slug);
  if (!game) return { title: "Reviews" };

  return {
    title: `Reviews for ${game.title} — Savepoint`,
    description: `Read community reviews of ${game.title} on Savepoint.`,
  };
}

export default async function GameReviewsPage({ params, searchParams }: ReviewsPageProps) {
  const { slug } = await params;
  const { sort: rawSort } = await searchParams;
  const sort: SortOption = isValidSort(rawSort) ? rawSort : "popular";

  const [game, session] = await Promise.all([getOrSyncGame(slug), auth()]);
  if (!game) notFound();

  const userId = session?.user?.id ?? null;

  // Parallel: reviews + stats + current user's existing review
  const [reviews, stats, userExistingReview] = await Promise.all([
    getGameReviews(game.id, {
      sort,
      limit: 30,
      excludeUserId: userId ?? undefined,
    }),
    getGameStats(game.id),
    userId ? getUserGameReview(userId, game.id) : null,
  ]);

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Back breadcrumb */}
      <Link
        href={`/games/${game.slug}`}
        className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6 w-fit"
      >
        <ArrowLeftIcon className="size-4" />
        Back to {game.title}
      </Link>

      {/* Game mini-header */}
      <div className="flex items-center gap-4 mb-8">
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
        <div>
          <Link
            href={`/games/${game.slug}`}
            className="text-lg font-semibold hover:text-primary transition-colors"
          >
            {game.title}
          </Link>
          <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground">
            <span>{stats.reviewCount.toLocaleString()} reviews</span>
            {game.avgRating !== null && (
              <StarRatingDisplay rating={game.avgRating} size="sm" showText />
            )}
          </div>
        </div>
      </div>

      {/* Write / Edit review section */}
      {userId && (
        <div className="rounded-xl border border-border bg-card p-5 mb-8">
          <h2 className="text-sm font-semibold flex items-center gap-2 mb-4">
            <PenLineIcon className="size-4 text-muted-foreground" />
            {userExistingReview ? "Your review" : "Write a review"}
          </h2>
          <ReviewEditor
            gameId={game.id}
            gameSlug={game.slug}
            existingReview={userExistingReview}
          />
        </div>
      )}

      {!userId && (
        <div className="rounded-xl border border-dashed border-border p-6 mb-8 text-center">
          <p className="text-sm text-muted-foreground mb-3">
            Sign in to write a review
          </p>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            Sign in
          </Link>
        </div>
      )}

      {/* Sort controls */}
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-base font-semibold">
          Community reviews
          {stats.reviewCount > 0 && (
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              ({stats.reviewCount.toLocaleString()})
            </span>
          )}
        </h2>
        <div className="flex items-center gap-1">
          {VALID_SORTS.map((s) => (
            <Link
              key={s}
              href={`/games/${slug}/reviews?sort=${s}`}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize ${
                sort === s
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent"
              }`}
            >
              {s}
            </Link>
          ))}
        </div>
      </div>

      {/* Review list */}
      {reviews.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center">
          <p className="text-muted-foreground text-sm">
            No reviews yet. Be the first to share your thoughts!
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {reviews.slice(0, 30).map((review) => (
            <ReviewCard
              key={review.id}
              review={{
                ...review,
                publishedAt: review.publishedAt,
              }}
              isAuthenticated={!!userId}
              viewerLiked={false}
            />
          ))}
        </div>
      )}
    </div>
  );
}
