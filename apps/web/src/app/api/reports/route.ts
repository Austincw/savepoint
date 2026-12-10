import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { withRateLimit } from "@/lib/ratelimit";
import { prisma } from "@/lib/prisma";
import { parseReport } from "@/lib/safety";
import { resolveReportTarget } from "@/server/safety/reports";

export const runtime = "nodejs";

// POST /api/reports  { targetType: COMMENT | REVIEW | USER, targetId, reason, details? }
// One report per reporter and item; reporting again answers the same and changes nothing.
// The reported person is never told, and nobody but the owner can read reports.
export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limited = await withRateLimit(req, "reports", user.id);
  if (limited) return limited;

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = parseReport(payload);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 422 });
  const { targetType, targetId, reason, details } = parsed.data;

  const target = await resolveReportTarget(targetType, targetId, user.id);
  if (!target.ok) return NextResponse.json({ error: target.error }, { status: target.status });

  const fresh = {
    targetUserId: target.targetUserId,
    reason,
    details: details ?? null,
    snapshot: target.snapshot as object,
  };

  // A report you made earlier that was already handled or dismissed is reopened with what
  // the content says now (otherwise one dismissal would silence you about that item forever).
  await prisma.report.updateMany({
    where: { reporterId: user.id, targetType, targetId, status: { not: "OPEN" } },
    data: { ...fresh, status: "OPEN", handledAt: null, createdAt: new Date() },
  });

  // Otherwise one open report per reporter and item; repeating it changes nothing
  await prisma.report.upsert({
    where: { reporterId_targetType_targetId: { reporterId: user.id, targetType, targetId } },
    create: { reporterId: user.id, targetType, targetId, ...fresh, ...(details ? {} : { details: undefined }) },
    update: {},
  });

  return NextResponse.json({ success: true }, { status: 201 });
}
