import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { getBlockedAndMuted } from "@/server/queries/safety";

export const runtime = "nodejs";

// GET /api/users/me/blocks -> { blocked: [...], muted: [...] } (only the caller's own lists)
export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return NextResponse.json(await getBlockedAndMuted(user.id));
}
