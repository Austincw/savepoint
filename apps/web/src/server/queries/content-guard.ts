import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { type AntiSpamConfig, getAntiSpamConfig } from "@/lib/anti-spam-config";
import { type ContentCheckResult, type ContentKind, checkContent, repeatKey } from "@/lib/content-check";

// Loads what the pure check needs and runs it. Call `guardContent` before saving a
// comment, reply, review or list, and `rememberContent` after it was saved (also
// after an edit that changed the text).
//
// Repeat history is a short-lived record of hashed text in Redis, not a look through
// the database: it survives deleted posts and hard-deleted lists, sees edits, has no
// "last N posts" blind spot, and the text itself is never stored there. If Redis is
// down the repeat rule is skipped (the other rules still apply).

export interface GuardInput {
  userId: string;
  kind: ContentKind;
  /** For lists, pass the title and description joined with a newline. */
  text: string;
  /** When editing: the text before the edit. Unchanged text is not a repeat of itself. */
  previousText?: string;
  config?: AntiSpamConfig;
  now?: Date;
}

const repeatRedisKey = (userId: string, kind: ContentKind, text: string) =>
  `spam:repeat:${userId}:${kind}:${createHash("sha256").update(repeatKey(text)).digest("hex").slice(0, 32)}`;

const countsAsRepeatCandidate = (text: string, config: AntiSpamConfig) =>
  config.repeatWindowHours > 0 && repeatKey(text).length >= config.repeatMinChars;

export async function guardContent(input: GuardInput): Promise<ContentCheckResult> {
  const config = input.config ?? getAntiSpamConfig();
  if (!config.checksEnabled) return { ok: true };

  const now = input.now ?? new Date();
  const user = await prisma.user.findUnique({ where: { id: input.userId }, select: { createdAt: true } });
  // An unknown account counts as brand new.
  const accountAgeHours = user ? (now.getTime() - user.createdAt.getTime()) / 3_600_000 : 0;

  const unchangedEdit = input.previousText !== undefined && repeatKey(input.previousText) === repeatKey(input.text);
  let repeatSeen = false;
  if (!unchangedEdit && countsAsRepeatCandidate(input.text, config)) {
    try {
      repeatSeen = (await redis.exists(repeatRedisKey(input.userId, input.kind, input.text))) > 0;
    } catch (err) {
      console.error("[content-check] repeat lookup failed; skipping the repeat rule:", err);
    }
  }

  const result = checkContent({ text: input.text, kind: input.kind, accountAgeHours, repeatSeen }, config);
  // Rule name only, never the text.
  if (!result.ok) console.info(`[content-check] refused rule=${result.rule} kind=${input.kind}`);
  return result;
}

export async function rememberContent(input: {
  userId: string;
  kind: ContentKind;
  text: string;
  config?: AntiSpamConfig;
}): Promise<void> {
  const config = input.config ?? getAntiSpamConfig();
  if (!config.checksEnabled || !countsAsRepeatCandidate(input.text, config)) return;
  try {
    await redis.set(repeatRedisKey(input.userId, input.kind, input.text), "1", { ex: config.repeatWindowHours * 3600 });
  } catch (err) {
    console.error("[content-check] could not record text for repeat detection:", err);
  }
}
