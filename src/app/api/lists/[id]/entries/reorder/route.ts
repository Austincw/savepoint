import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const reorderSchema = z.object({
  // Array of { entryId, position } pairs — the new ordering
  entries: z.array(z.object({ entryId: z.string().cuid(), position: z.number().int().min(1) })).min(1),
});

// PATCH /api/lists/[id]/entries/reorder — bulk update positions
export async function PATCH(req: NextRequest, context: RouteContext) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "writes", user.id);
  if (limited) return limited;

  const { id: listId } = await context.params;

  const list = await prisma.gameList.findUnique({ where: { id: listId }, select: { userId: true } });
  if (!list || list.userId !== user.id) return NextResponse.json({ error: "List not found." }, { status: 404 });

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const parsed = reorderSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid input." }, { status: 422 });

  // Update each entry's position in a transaction
  await prisma.$transaction(
    parsed.data.entries.map(({ entryId, position }) =>
      prisma.gameListEntry.update({
        where: { id: entryId, listId }, // ensure entry belongs to this list
        data: { position },
      })
    )
  );

  return NextResponse.json({ success: true });
}
