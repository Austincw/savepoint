import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { type AntiSpamConfig, getAntiSpamConfig } from "@/lib/anti-spam-config";
import { type ContentCheckResult, type ContentKind, checkContent, repeatKey } from "@/lib/content-check";

// Loads what the pure check needs and runs it. Call a guard before saving a comment,
// review or list, and `release()` it only if the save then fails.
//
// Repeat detection reserves the text in Redis in one atomic step (SET NX with an expiry)
// as part of the check, so two identical posts sent at the same moment cannot both pass.
// Only a hash of the text is stored, never the text. The reservation survives deleted
// posts and hard-deleted lists, and lasts as long as the repeat window. If Redis is down
// the repeat rule is skipped (the other rules still apply).

export type GuardOk = { ok: true; release: () => Promise<void> };
export type GuardRefused = Extract<ContentCheckResult, { ok: false }>;
export type GuardResult = GuardOk | GuardRefused;

const allowed: GuardOk = { ok: true, release: async () => {} };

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

function refused(result: ContentCheckResult, kind: ContentKind): GuardRefused {
  if (result.ok) throw new Error("expected a refusal");
  // Rule name only, never the text.
  console.info(`[content-check] refused rule=${result.rule} kind=${kind}`);
  return result;
}

export async function guardContent(input: GuardInput): Promise<GuardResult> {
  const config = input.config ?? getAntiSpamConfig();
  if (!config.checksEnabled) return allowed;

  const now = input.now ?? new Date();
  const user = await prisma.user.findUnique({ where: { id: input.userId }, select: { createdAt: true } });
  // An unknown account counts as brand new.
  const accountAgeHours = user ? (now.getTime() - user.createdAt.getTime()) / 3_600_000 : 0;

  const check = (repeatSeen: boolean) =>
    checkContent({ text: input.text, kind: input.kind, accountAgeHours, repeatSeen }, config);

  // Links first: text refused here is never reserved, so a corrected retry is not a "repeat"
  const first = check(false);
  if (!first.ok) return refused(first, input.kind);

  const unchangedEdit = input.previousText !== undefined && repeatKey(input.previousText) === repeatKey(input.text);
  const candidate = config.repeatWindowHours > 0 && repeatKey(input.text).length >= config.repeatMinChars;
  if (unchangedEdit || !candidate) return allowed;

  const key = repeatRedisKey(input.userId, input.kind, input.text);
  try {
    const reserved = await redis.set(key, "1", { nx: true, ex: config.repeatWindowHours * 3600 });
    if (reserved === null) return refused(check(true), input.kind);
  } catch (err) {
    console.error("[content-check] repeat reservation failed; skipping the repeat rule:", err);
    return allowed;
  }

  return {
    ok: true,
    release: async () => {
      try {
        await redis.del(key);
      } catch (err) {
        console.error("[content-check] could not release a repeat reservation:", err);
      }
    },
  };
}

/** Run the save; if it throws, free the reservation so a retry is not called a repeat. */
export async function withRelease<T>(verdict: GuardOk, save: () => Promise<T>): Promise<T> {
  try {
    return await save();
  } catch (err) {
    await verdict.release();
    throw err;
  }
}

// ---- Reviews and lists -------------------------------------------------------
// Private reviews and lists are skipped: only their owner can see them, and they are
// checked when (if) they are made public.

/** The text of a list that is checked: title, then description. */
export const listText = (title: string, description?: string | null) => (description ? `${title}\n${description}` : title);

/**
 * One review per person per game: an edit, or a rewrite after deleting, may keep its own
 * text. A review that was private before has no public text to keep, so it is checked fully.
 */
export async function guardReview(input: {
  userId: string;
  gameId: string;
  body: string;
  isPrivate: boolean;
}): Promise<GuardResult> {
  if (input.isPrivate) return allowed;
  const existing = await prisma.review.findUnique({
    where: { userId_gameId: { userId: input.userId, gameId: input.gameId } },
    select: { body: true, isPrivate: true },
  });
  return guardContent({
    userId: input.userId,
    kind: "review",
    text: input.body,
    previousText: existing && !existing.isPrivate ? existing.body : undefined,
  });
}

export async function guardList(input: {
  userId: string;
  title: string;
  description?: string | null;
  isPublic: boolean;
  /** When editing: the public list as it was before. */
  previous?: { title: string; description: string | null };
}): Promise<GuardResult> {
  if (!input.isPublic) return allowed;
  return guardContent({
    userId: input.userId,
    kind: "list",
    text: listText(input.title, input.description),
    previousText: input.previous ? listText(input.previous.title, input.previous.description) : undefined,
  });
}

type ListState = { title: string; description: string | null; isPublic: boolean };
type ListPatch = { title?: string; description?: string | null; isPublic?: boolean };

/** Check a list edit: the list as it will be after the patch, against the list as it was. */
export async function guardListUpdate(userId: string, existing: ListState, patch: ListPatch): Promise<GuardResult> {
  if (patch.title === undefined && patch.description === undefined && patch.isPublic === undefined) return allowed;
  const next = {
    title: patch.title ?? existing.title,
    description: patch.description !== undefined ? patch.description : existing.description,
    isPublic: patch.isPublic ?? existing.isPublic,
  };
  return guardList({
    userId,
    ...next,
    // A private list has no public text of its own to keep
    previous: existing.isPublic ? { title: existing.title, description: existing.description } : undefined,
  });
}
