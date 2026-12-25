import { type NextRequest, NextResponse } from "next/server";
import { withRateLimit } from "@/lib/ratelimit";
import { getSessionUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { MENTIONS_SELECT, toMentionList } from "@/lib/mentions";
import { parsePageSize } from "@/lib/pagination";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ slug: string }>;
}

// GET /api/games/[slug]/reviews?sort=recent|top&cursor=<base64>&limit=20
export async function GET(req: NextRequest, context: RouteContext) {
  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { slug } = await context.params;

  const game = await prisma.game.findUnique({ where: { slug }, select: { id: true } });
  if (!game) return NextResponse.json({ error: "Game not found." }, { status: 404 });

  const { searchParams } = req.nextUrl;
  const sort = searchParams.get("sort") === "top" ? "top" : "recent";
  const cursor = searchParams.get("cursor");
  const limit = parsePageSize(searchParams.get("limit"), 20);
  const viewer = await getSessionUser(req);

  const reviews = await prisma.review.findMany({
    where: {
      gameId: game.id,
      deletedAt: null,
      isPrivate: false,
      ...(cursor ? { publishedAt: { lt: new Date(Buffer.from(cursor, "base64url").toString()) } } : {}),
    },
    orderBy: sort === "top"
      ? [{ likes: { _count: "desc" as const } }, { publishedAt: "desc" as const }]
      : { publishedAt: "desc" as const },
    take: limit + 1,
    select: {
      id: true, body: true, rating: true, hasSpoilers: true, publishedAt: true, updatedAt: true,
      _count: { select: { likes: true } },
      ...MENTIONS_SELECT,
      user: {
        select: { id: true, username: true, displayName: true, name: true, avatarUrl: true, image: true },
      },
    },
  });

  // Check if viewer liked any of these reviews
  let likedIds = new Set<string>();
  if (viewer?.id && reviews.length > 0) {
    const liked = await prisma.reviewLike.findMany({
      where: { userId: viewer.id, reviewId: { in: reviews.map((r) => r.id) } },
      select: { reviewId: true },
    });
    likedIds = new Set(liked.map((l) => l.reviewId));
  }

  const hasMore = reviews.length > limit;
  const items = (hasMore ? reviews.slice(0, limit) : reviews).map(({ mentions, ...r }) => ({
    ...r,
    mentions: toMentionList(mentions),
    likedByViewer: likedIds.has(r.id),
  }));
  const nextCursor = hasMore
    ? Buffer.from(items[items.length - 1].publishedAt.toISOString()).toString("base64url")
    : null;

  return NextResponse.json({ items, nextCursor });
}
