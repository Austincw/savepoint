import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";
import { enqueueJob } from "@/server/jobs/queue";

export const runtime = "nodejs";

// POST /api/achievements/sync
// Body: { platform: "STEAM" | "PSN" | "XBOX", gameId?: string }
export async function POST(req: NextRequest) {
  const limited = await withRateLimit(req, "writes");
  if (limited) return limited;

  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { platform?: string; gameId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { platform, gameId } = body;
  if (!platform || !["STEAM", "PSN", "XBOX"].includes(platform)) {
    return NextResponse.json({ error: "Invalid platform" }, { status: 400 });
  }

  const platformAccount = await prisma.platformAccount.findUnique({
    where: {
      userId_platform: {
        userId: user.id,
        platform: platform as "STEAM" | "PSN" | "XBOX",
      },
    },
    select: { id: true },
  });

  if (!platformAccount) {
    return NextResponse.json(
      { error: "No linked account for this platform" },
      { status: 404 }
    );
  }

  const jobType =
    platform === "STEAM"
      ? "sync-steam-achievements"
      : platform === "PSN"
        ? "sync-psn-trophies"
        : "sync-xbox-achievements";

  await enqueueJob({
    type: jobType,
    userId: user.id,
    payload: {
      userId: user.id,
      platformAccountId: platformAccount.id,
      gameId,
    },
  });

  return NextResponse.json({ queued: true });
}
