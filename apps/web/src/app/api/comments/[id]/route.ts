import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { commentsEnabled } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";
import { getCommentContext } from "@/server/queries/comments";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

// DELETE /api/comments/[id]
// Soft delete, author only. The row stays so replies keep their thread ("[deleted]"),
// and the text is kept for moderation until the retention policy is decided.
export async function DELETE(req: NextRequest, context: RouteContext) {
  if (!commentsEnabled()) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "writes", user.id);
  if (limited) return limited;

  const { id } = await context.params;
  const comment = await getCommentContext(id);

  // Missing and not-yours look the same
  if (!comment || comment.userId !== user.id) {
    return NextResponse.json({ error: "Comment not found." }, { status: 404 });
  }

  if (!comment.deletedAt) {
    await prisma.comment.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  return NextResponse.json({ success: true });
}
