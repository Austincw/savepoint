import { prisma } from "@/lib/prisma";
import { type AntiSpamConfig, getAntiSpamConfig } from "@/lib/anti-spam-config";
import { extractHandles } from "@/lib/mentions";
import { getBlockedEitherWayIds } from "@/server/queries/safety";

export interface ResolvedMention {
  userId: string;
  /** What was typed, lower case. */
  handle: string;
  /** The person's username now. */
  username: string;
}

// Turns "@names" in a post into the real people they mean. Names that are not people,
// yourself, and anyone blocked either way stay plain text, silently (nobody learns who
// blocked whom). Only the first people in the order written count, up to the cap.
// A post nobody else can see (a private review) mentions nobody.
export async function resolveMentions(input: {
  authorId: string;
  text: string;
  visible?: boolean;
  config?: AntiSpamConfig;
}): Promise<ResolvedMention[]> {
  if (input.visible === false) return [];
  const config = input.config ?? getAntiSpamConfig();

  const handles = extractHandles(input.text);
  if (handles.length === 0) return [];

  // One query for every name; usernames are stored in lower case
  const users = await prisma.user.findMany({
    where: { username: { in: handles } },
    select: { id: true, username: true },
  });
  const byHandle = new Map(
    users.filter((u) => u.username && u.id !== input.authorId).map((u) => [u.username as string, u.id])
  );
  const candidates = handles.filter((h) => byHandle.has(h));
  if (candidates.length === 0) return [];

  const blocked = await getBlockedEitherWayIds(
    input.authorId,
    candidates.map((h) => byHandle.get(h) as string)
  );

  return candidates
    .filter((h) => !blocked.has(byHandle.get(h) as string))
    .slice(0, config.mentionsPerPost)
    .map((h) => ({ userId: byHandle.get(h) as string, handle: h, username: h }));
}
