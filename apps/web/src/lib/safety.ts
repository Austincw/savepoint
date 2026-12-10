import { z } from "zod";

// Pure safety rules (block, mute, report). No database access, safe in the browser.

export const MAX_BLOCKS = 1000;
export const MAX_MUTES = 1000;
export const REPORT_DETAILS_MAX = 500;

export const REPORT_TARGETS = ["COMMENT", "REVIEW", "USER"] as const;
export const REPORT_REASONS = ["SPAM", "HARASSMENT", "SEXUAL", "SPOILER", "OTHER"] as const;

export type ReportTarget = (typeof REPORT_TARGETS)[number];
export type ReportReasonName = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABELS: Record<ReportReasonName, string> = {
  SPAM: "Spam",
  HARASSMENT: "Harassment or hate",
  SEXUAL: "Sexual content",
  SPOILER: "Spoiler without a warning",
  OTHER: "Something else",
};

// Everyone whose content I should not see: people I blocked, people who blocked me
// (both directions), and people I muted.
export function hiddenUserIds(input: {
  blocked: readonly string[];
  blockedBy: readonly string[];
  muted: readonly string[];
}): Set<string> {
  return new Set([...input.blocked, ...input.blockedBy, ...input.muted]);
}

type RelationshipCheck = { ok: true } | { ok: false; status: 422; error: string };

export function checkRelationshipChange(input: {
  kind: "block" | "mute";
  actorId: string;
  targetId: string;
  alreadyExists: boolean;
  currentCount: number;
}): RelationshipCheck {
  if (input.actorId === input.targetId) {
    return { ok: false, status: 422, error: `You can't ${input.kind} yourself.` };
  }
  const max = input.kind === "block" ? MAX_BLOCKS : MAX_MUTES;
  // Repeating something that already exists is harmless, so it never hits the cap
  if (!input.alreadyExists && input.currentCount >= max) {
    return { ok: false, status: 422, error: `You've reached the limit of ${max}.` };
  }
  return { ok: true };
}

const reportSchema = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.string().min(1).max(100),
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(REPORT_DETAILS_MAX).optional(),
});

export type ReportInput = {
  targetType: ReportTarget;
  targetId: string;
  reason: ReportReasonName;
  details?: string;
};

export function parseReport(input: unknown): { ok: true; data: ReportInput } | { ok: false; error: string } {
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid report." };

  const { details, ...rest } = parsed.data;
  return { ok: true, data: { ...rest, ...(details ? { details } : {}) } };
}
