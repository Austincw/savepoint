import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { commentsEnabled } from "@/lib/feature-flags";
import { canViewReview } from "@/lib/review-access";
import { decodeCursor, parsePageSize } from "@/lib/pagination";
import { getReviewById } from "@/server/queries/reviews";
import { getTopLevelComments } from "@/server/queries/comments";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

// GET /api/reviews/[id]/comments?cursor=<base64>&limit=20
// Top-level comments, newest first, each with a preview of its first replies.
export async function GET(req: NextRequest, context: RouteContext) {
  if (!commentsEnabled()) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { id } = await context.params;
  const [review, viewer] = await Promise.all([getReviewById(id), getSessionUser(req)]);

  // Same answer for missing, deleted, and private-to-others: no hint that it exists
  if (!review || !canViewReview(review, viewer?.id)) {
    return NextResponse.json({ error: "Review not found." }, { status: 404 });
  }

  const { searchParams } = req.nextUrl;
  const cursor = searchParams.get("cursor");
  if (cursor && !decodeCursor(cursor)) {
    return NextResponse.json({ error: "Invalid cursor." }, { status: 400 });
  }

  const result = await getTopLevelComments(id, {
    limit: parsePageSize(searchParams.get("limit"), 20),
    cursor,
    viewerId: viewer?.id ?? null,
  });

  return NextResponse.json(result);
}
