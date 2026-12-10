import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { commentsEnabled } from "@/lib/feature-flags";
import { canViewReview } from "@/lib/review-access";
import { decodeCursor, parsePageSize } from "@/lib/pagination";
import { getCommentContext, getReplies } from "@/server/queries/comments";
import { getHiddenUserIds } from "@/server/queries/safety";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

// GET /api/comments/[id]/replies?cursor=<base64>&limit=20
// Live replies to a top-level comment, oldest first.
export async function GET(req: NextRequest, context: RouteContext) {
  if (!commentsEnabled()) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { id } = await context.params;
  const [comment, viewer] = await Promise.all([getCommentContext(id), getSessionUser(req)]);

  // Threads are one level deep, so a reply has no replies of its own
  if (!comment || comment.parentId || !canViewReview(comment.review, viewer?.id)) {
    return NextResponse.json({ error: "Comment not found." }, { status: 404 });
  }

  const { searchParams } = req.nextUrl;
  const cursor = searchParams.get("cursor");
  if (cursor && !decodeCursor(cursor)) {
    return NextResponse.json({ error: "Invalid cursor." }, { status: 400 });
  }

  const result = await getReplies(id, {
    limit: parsePageSize(searchParams.get("limit"), 20),
    cursor,
    viewerId: viewer?.id ?? null,
    excludeUserIds: await getHiddenUserIds(viewer?.id),
  });

  return NextResponse.json(result);
}
