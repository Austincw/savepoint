import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

// GET /api/platform-accounts — list all linked platform accounts for the current user
export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const accounts = await prisma.platformAccount.findMany({
    where: { userId: user.id },
    select: {
      id: true, platform: true, externalId: true, username: true,
      isPublic: true, syncedAt: true, createdAt: true,
    },
    orderBy: { platform: "asc" },
  });

  return NextResponse.json(accounts);
}
