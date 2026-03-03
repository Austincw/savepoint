import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

// POST /api/lists/[id]/like — toggle like on a list
export async function POST(req: NextRequest, context: RouteContext) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "writes", user.id);
  if (limited) return limited;

  const { id: listId } = await context.params;

  const list = await prisma.gameList.findUnique({ where: { id: listId }, select: { id: true, isPublic: true } });
  if (!list || !list.isPublic) return NextResponse.json({ error: "List not found." }, { status: 404 });

  const existing = await prisma.gameListLike.findUnique({
    where: { userId_listId: { userId: user.id, listId } },
  });

  if (existing) {
    await prisma.gameListLike.delete({ where: { userId_listId: { userId: user.id, listId } } });
    return NextResponse.json({ liked: false });
  }

  await prisma.gameListLike.create({ data: { userId: user.id, listId } });
  return NextResponse.json({ liked: true });
}
