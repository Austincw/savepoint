import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";
import { invalidateAuthorFeeds } from "@/server/queries/feed";
import { invalidateUser, invalidateGame } from "@/lib/cache";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

// DELETE /api/reviews/[id]
export async function DELETE(req: NextRequest, context: RouteContext) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "writes", user.id);
  if (limited) return limited;

  const { id } = await context.params;

  const review = await prisma.review.findUnique({
    where: { id },
    select: { userId: true, game: { select: { slug: true } } },
  });

  if (!review || review.userId !== user.id) {
    return NextResponse.json({ error: "Review not found." }, { status: 404 });
  }

  await prisma.review.update({ where: { id }, data: { deletedAt: new Date() } });

  await invalidateAuthorFeeds(user.id);
  if (user.username) invalidateUser(user.username);
  invalidateGame(review.game.slug);

  return NextResponse.json({ success: true });
}
