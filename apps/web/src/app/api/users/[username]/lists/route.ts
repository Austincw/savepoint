import { type NextRequest, NextResponse } from "next/server";
import { withRateLimit } from "@/lib/ratelimit";
import { getUserByUsername } from "@/server/queries/users";
import { getUserLists } from "@/server/queries/lists";
import { getSessionUser } from "@/lib/session";
import { parsePageSize } from "@/lib/pagination";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ username: string }>;
}

// GET /api/users/[username]/lists?limit=20
export async function GET(req: NextRequest, context: RouteContext) {
  const limited = await withRateLimit(req, "api");
  if (limited) return limited;

  const { username } = await context.params;
  const profile = await getUserByUsername(username);
  if (!profile) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const viewer = await getSessionUser(req);
  const isOwn = viewer?.id === profile.id;

  const limit = parsePageSize(req.nextUrl.searchParams.get("limit"), 20);

  const lists = await getUserLists(profile.id, { includePrivate: isOwn, limit });
  return NextResponse.json(lists);
}
