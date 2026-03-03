import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string; gameId: string }>;
}

// DELETE /api/lists/[id]/entries/[gameId] — remove a game from the list
export async function DELETE(req: NextRequest, context: RouteContext) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "writes", user.id);
  if (limited) return limited;

  const { id: listId, gameId } = await context.params;

  const list = await prisma.gameList.findUnique({ where: { id: listId }, select: { userId: true } });
  if (!list || list.userId !== user.id) return NextResponse.json({ error: "List not found." }, { status: 404 });

  try {
    await prisma.gameListEntry.delete({ where: { listId_gameId: { listId, gameId } } });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Entry not found." }, { status: 404 });
  }
}
