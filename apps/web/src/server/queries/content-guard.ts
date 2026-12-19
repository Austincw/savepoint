import { prisma } from "@/lib/prisma";
import { type AntiSpamConfig, getAntiSpamConfig } from "@/lib/anti-spam-config";
import { type ContentCheckResult, type ContentKind, checkContent, repeatKey } from "@/lib/content-check";

// Loads what the pure check needs (account age, the person's own recent text) and
// runs it. Call this before saving a comment, reply, review or list.

const HISTORY_LIMIT = 50;

export interface GuardInput {
  userId: string;
  kind: ContentKind;
  /** For lists, pass the title and description joined with a newline. */
  text: string;
  /** The item being edited, so an edit is not compared with itself. */
  excludeId?: string;
  config?: AntiSpamConfig;
  now?: Date;
}

async function recentTexts(kind: ContentKind, userId: string, since: Date, excludeId?: string): Promise<string[]> {
  const common = { orderBy: { createdAt: "desc" as const }, take: HISTORY_LIMIT };
  // Deleted items are included on purpose: delete-and-repost is still a repeat.
  if (kind === "comment") {
    const rows = await prisma.comment.findMany({
      where: { userId, createdAt: { gte: since }, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { body: true },
      ...common,
    });
    return rows.map((r) => r.body);
  }
  if (kind === "review") {
    // Reviews record their creation time as publishedAt
    const rows = await prisma.review.findMany({
      where: { userId, publishedAt: { gte: since }, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { body: true },
      orderBy: { publishedAt: "desc" },
      take: HISTORY_LIMIT,
    });
    return rows.map((r) => r.body);
  }
  const rows = await prisma.gameList.findMany({
    where: { userId, createdAt: { gte: since }, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { title: true, description: true },
    ...common,
  });
  return rows.map((r) => (r.description ? `${r.title}\n${r.description}` : r.title));
}

export async function guardContent(input: GuardInput): Promise<ContentCheckResult> {
  const config = input.config ?? getAntiSpamConfig();
  if (!config.checksEnabled) return { ok: true };

  const now = input.now ?? new Date();
  const user = await prisma.user.findUnique({ where: { id: input.userId }, select: { createdAt: true } });
  // An unknown account counts as brand new.
  const accountAgeHours = user ? (now.getTime() - user.createdAt.getTime()) / 3_600_000 : 0;

  // Only look up history when a repeat could actually be refused.
  const mayRepeat = config.repeatWindowHours > 0 && repeatKey(input.text).length >= config.repeatMinChars;
  const since = new Date(now.getTime() - config.repeatWindowHours * 3_600_000);
  const history = mayRepeat ? await recentTexts(input.kind, input.userId, since, input.excludeId) : [];

  const result = checkContent({ text: input.text, kind: input.kind, accountAgeHours, recentTexts: history }, config);
  // Rule name only, never the text.
  if (!result.ok) console.info(`[content-check] refused rule=${result.rule} kind=${input.kind}`);
  return result;
}
