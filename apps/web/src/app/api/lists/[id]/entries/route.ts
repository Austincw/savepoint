import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";
import { recordActivity } from "@/server/queries/feed";
import { z } from "zod";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const addEntrySchema = z.object({
  gameId: z.string().cuid(),
  note: z.string().max(500).optional(),
});

// POST /api/lists/[id]/entries — add a game to the list
export async function POST(req: NextRequest, context: RouteContext) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "writes", user.id);
  if (limited) return limited;

  const { id: listId } = await context.params;

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const parsed = addEntrySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid input." }, { status: 422 });

  const list = await prisma.gameList.findUnique({
    where: { id: listId },
    select: { userId: true, isPublic: true, title: true, _count: { select: { entries: true } } },
  });
  if (!list || list.userId !== user.id) return NextResponse.json({ error: "List not found." }, { status: 404 });

  const { gameId, note } = parsed.data;

  try {
    const entry = await prisma.gameListEntry.upsert({
      where: { listId_gameId: { listId, gameId } },
      create: { listId, gameId, note: note?.trim() ?? null, position: list._count.entries + 1 },
      update: { note: note?.trim() ?? null },
    });

    if (list.isPublic) {
      await recordActivity({
        userId: user.id,
        type: "ADD_TO_LIST",
        gameId,
        listId,
        metadata: { listTitle: list.title },
      });
    }

    return NextResponse.json({ success: true, data: { entryId: entry.id } }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/lists/[id]/entries]", error);
    return NextResponse.json({ error: "Failed to add game to list." }, { status: 500 });
  }
}
