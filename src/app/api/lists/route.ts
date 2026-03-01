import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { withRateLimit } from "@/lib/ratelimit";
import { getPublicLists, getUserLists } from "@/server/queries/lists";

export const runtime = "nodejs";

// GET /api/lists?sort=recent|popular&mine=true
export async function GET(req: NextRequest) {
  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { searchParams } = req.nextUrl;
  const sort = searchParams.get("sort") === "popular" ? "popular" : "recent";
  const mine = searchParams.get("mine") === "true";
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "20", 10), 50);

  if (mine) {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const lists = await getUserLists(session.user.id, {
      includePrivate: true,
      limit,
    });
    return NextResponse.json(lists);
  }

  const lists = await getPublicLists({ sort, limit });
  return NextResponse.json(lists);
}
