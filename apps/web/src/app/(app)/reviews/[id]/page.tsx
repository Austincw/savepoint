import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canViewReview } from "@/lib/review-access";
import { getReviewById } from "@/server/queries/reviews";
import { commentDownvotesEnabled, commentsEnabled } from "@/lib/feature-flags";
import { getTopLevelComments } from "@/server/queries/comments";
import { getHiddenUserIds } from "@/server/queries/safety";
import { ReviewCard } from "@/components/review/review-card";
import { CommentSection } from "@/components/review/comment-section";
import { ReportButton } from "@/components/safety/report-button";
import { ArrowLeftIcon, PenLineIcon } from "lucide-react";

interface ReviewPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: ReviewPageProps): Promise<Metadata> {
  const { id } = await params;
  const [review, session] = await Promise.all([getReviewById(id), auth()]);
  if (!review || !canViewReview(review, session?.user?.id)) return { title: "Review" };

  const author = review.user.displayName ?? review.user.name ?? review.user.username ?? "A player";
  return { title: `${author}'s review of ${review.game.title}` };
}

export default async function ReviewPage({ params }: ReviewPageProps) {
  const { id } = await params;
  const [review, session] = await Promise.all([getReviewById(id), auth()]);
  const viewerId = session?.user?.id ?? null;

  // Same response for "missing", "deleted" and "private": no hint that it exists.
  if (!review || !canViewReview(review, viewerId)) notFound();

  const viewerLiked = viewerId
    ? !!(await prisma.reviewLike.findUnique({
        where: { userId_reviewId: { userId: viewerId, reviewId: review.id } },
        select: { reviewId: true },
      }))
    : false;

  // Comments are hidden entirely (no section, no requests) while the flag is off
  const initialComments = commentsEnabled()
    ? await getTopLevelComments(review.id, {
        limit: 20,
        viewerId,
        excludeUserIds: await getHiddenUserIds(viewerId),
      })
    : null;

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 py-8 flex flex-col gap-6">
      <Link
        href={`/games/${review.game.slug}/reviews`}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors w-fit"
      >
        <ArrowLeftIcon className="size-4" />
        All reviews of {review.game.title}
      </Link>

      {viewerId === review.userId && (
        <Link
          href={`/games/${review.game.slug}/reviews`}
          className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline w-fit -mt-3"
        >
          <PenLineIcon className="size-4" />
          Edit or delete your review
        </Link>
      )}

      <ReviewCard
        review={review}
        viewerLiked={viewerLiked}
        isAuthenticated={!!viewerId}
        hideCommentsLink
      />

      {viewerId && viewerId !== review.userId && (
        <div className="-mt-3 flex justify-end">
          <ReportButton targetType="REVIEW" targetId={review.id} label="Report review" />
        </div>
      )}

      {initialComments && (
        <CommentSection
          reviewId={review.id}
          initial={initialComments}
          isAuthenticated={!!viewerId}
          downvotesEnabled={commentDownvotesEnabled()}
        />
      )}
    </div>
  );
}
