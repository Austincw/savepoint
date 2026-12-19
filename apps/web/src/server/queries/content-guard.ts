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

// ---- Reviews and lists -------------------------------------------------------
// Private reviews and lists are skipped: only their owner can see them, and they are
// checked when (if) they are made public.

/** The text of a list that is checked: title, then description. */
export const listText = (title: string, description?: string | null) => (description ? `${title}\n${description}` : title);

/** One review per person per game: an edit, or a rewrite after deleting, may keep its own text. */
export async function guardReview(input: {
  userId: string;
  gameId: string;
  body: string;
  isPrivate: boolean;
}): Promise<ContentCheckResult> {
  if (input.isPrivate) return { ok: true };
  const existing = await prisma.review.findUnique({
    where: { userId_gameId: { userId: input.userId, gameId: input.gameId } },
    select: { body: true },
  });
  return guardContent({ userId: input.userId, kind: "review", text: input.body, previousText: existing?.body });
}

export async function rememberReview(input: { userId: string; body: string; isPrivate: boolean }): Promise<void> {
  if (input.isPrivate) return;
  await rememberContent({ userId: input.userId, kind: "review", text: input.body });
}

export async function guardList(input: {
  userId: string;
  title: string;
  description?: string | null;
  isPublic: boolean;
  /** When editing: the list as it was before. */
  previous?: { title: string; description: string | null };
}): Promise<ContentCheckResult> {
  if (!input.isPublic) return { ok: true };
  return guardContent({
    userId: input.userId,
    kind: "list",
    text: listText(input.title, input.description),
    previousText: input.previous ? listText(input.previous.title, input.previous.description) : undefined,
  });
}

export async function rememberList(input: {
  userId: string;
  title: string;
  description?: string | null;
  isPublic: boolean;
}): Promise<void> {
  if (!input.isPublic) return;
  await rememberContent({ userId: input.userId, kind: "list", text: listText(input.title, input.description) });
}

type ListState = { title: string; description: string | null; isPublic: boolean };
type ListPatch = { title?: string; description?: string | null; isPublic?: boolean };

function mergeList(existing: ListState, patch: ListPatch): ListState {
  return {
    title: patch.title ?? existing.title,
    description: patch.description !== undefined ? patch.description : existing.description,
    isPublic: patch.isPublic ?? existing.isPublic,
  };
}

const touchesText = (patch: ListPatch) =>
  patch.title !== undefined || patch.description !== undefined || patch.isPublic !== undefined;

/** Check a list edit: the list as it will be after the patch, against the list as it was. */
export async function guardListUpdate(userId: string, existing: ListState, patch: ListPatch): Promise<ContentCheckResult> {
  if (!touchesText(patch)) return { ok: true };
  const next = mergeList(existing, patch);
  return guardList({
    userId,
    ...next,
    previous: { title: existing.title, description: existing.description },
  });
}

export async function rememberListUpdate(userId: string, existing: ListState, patch: ListPatch): Promise<void> {
  if (!touchesText(patch)) return;
  await rememberList({ userId, ...mergeList(existing, patch) });
}
