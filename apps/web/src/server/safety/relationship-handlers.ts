import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";
import { addRelationship, removeRelationship, type RelationshipKind } from "./relationships";

interface RouteContext {
  params: Promise<{ username: string }>;
}

// Shared PUT/DELETE handlers for /api/users/[username]/block and /mute.
// Always acts on behalf of the signed-in user only. Never tells the other person.
export function relationshipHandlers(kind: RelationshipKind) {
  const flag = kind === "block" ? "blocked" : "muted";

  async function resolve(req: NextRequest, context: RouteContext) {
    const viewer = await getSessionUser(req);
    if (!viewer) return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };

    const limited = await withRateLimit(req, "writes", viewer.id);
    if (limited) return { response: limited };

    const { username } = await context.params;
    const target = await prisma.user.findUnique({ where: { username }, select: { id: true } });
    if (!target) return { response: NextResponse.json({ error: "User not found." }, { status: 404 }) };

    return { viewerId: viewer.id, targetId: target.id };
  }

  async function PUT(req: NextRequest, context: RouteContext) {
    const r = await resolve(req, context);
    if (r.response) return r.response;

    const result = await addRelationship(kind, r.viewerId, r.targetId);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ [flag]: true });
  }

  async function DELETE(req: NextRequest, context: RouteContext) {
    const r = await resolve(req, context);
    if (r.response) return r.response;

    await removeRelationship(kind, r.viewerId, r.targetId);
    return NextResponse.json({ [flag]: false });
  }

  return { PUT, DELETE };
}
