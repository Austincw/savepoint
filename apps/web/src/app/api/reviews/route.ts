import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { saveReview } from "@/server/reviews/save-review";
import { recordActivity, invalidateAuthorFeeds } from "@/server/queries/feed";
import { invalidateUser, invalidateGame } from "@/lib/cache";
import { guardReview, withRelease } from "@/server/queries/content-guard";
import { syncReviewMentions } from "@/server/mentions/review-mentions";
import { z } from "zod";

export const runtime = "nodejs";

const reviewSchema = z.object({
  gameId: z.string().cuid(),
  gameSlug: z.string().min(1).max(150).trim(),
  body: z.string().min(1).max(10000).trim(),
  hasSpoilers: z.boolean().default(false),
  isPrivate: z.boolean().default(false),
});

// POST /api/reviews — create or update a review (one per user per game)
export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited =
    (await withRateLimit(req, "writes", user.id)) ?? (await withRateLimit(req, "creates", user.id));
  if (limited) return limited;

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid input." }, { status: 422 });

  const { gameId, gameSlug, body: reviewBody, hasSpoilers, isPrivate } = parsed.data;
  const userId = user.id;

  try {
    // Anti-spam: refused text is never saved or announced
    const verdict = await guardReview({ userId, gameId, body: reviewBody, isPrivate });
    if (!verdict.ok) return NextResponse.json({ error: verdict.message }, { status: 422 });

    const review = await withRelease(verdict, () =>
      saveReview({ userId, gameId, body: reviewBody, hasSpoilers, isPrivate })
    );
    // @mentions follow the text (never fails the review)
    await syncReviewMentions({ reviewId: review.id, authorId: userId, gameId, text: reviewBody, isPrivate });

    if (isPrivate) {
      await invalidateAuthorFeeds(userId);
    } else {
      await recordActivity({ userId, type: "POST_REVIEW", gameId, reviewId: review.id, metadata: { hasSpoilers }, bump: review.isNew });
    }

    if (user.username) invalidateUser(user.username);
    invalidateGame(gameSlug);

    return NextResponse.json({ success: true, data: { reviewId: review.id } }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/reviews]", error);
    return NextResponse.json({ error: "Failed to save review." }, { status: 500 });
  }
}
