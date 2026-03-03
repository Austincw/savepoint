import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { getFeedPage } from "@/server/queries/feed";

export const runtime = "nodejs";

// GET /api/feed?cursor=<base64>&limit=20
export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { searchParams } = req.nextUrl;
  const cursor = searchParams.get("cursor") ?? undefined;
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "20", 10), 50);

  const result = await getFeedPage(user.id, cursor, limit);
  return NextResponse.json(result, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
