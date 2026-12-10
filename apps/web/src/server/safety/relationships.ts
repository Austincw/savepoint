import { prisma } from "@/lib/prisma";
import { invalidateFollowerFeeds } from "@/lib/cache";
import { checkRelationshipChange } from "@/lib/safety";

export type RelationshipKind = "block" | "mute";
export type RelationshipResult = { ok: true } | { ok: false; status: 422; error: string };

// Block or mute someone. Repeating it is harmless. A block also removes any follow between
// the two people, in both directions, in the same transaction.
export async function addRelationship(
  kind: RelationshipKind,
  actorId: string,
  targetId: string
): Promise<RelationshipResult> {
  const isBlock = kind === "block";

  const [existing, currentCount] = await Promise.all([
    isBlock
      ? prisma.userBlock.findUnique({ where: { blockerId_blockedId: { blockerId: actorId, blockedId: targetId } } })
      : prisma.userMute.findUnique({ where: { muterId_mutedId: { muterId: actorId, mutedId: targetId } } }),
    isBlock ? prisma.userBlock.count({ where: { blockerId: actorId } }) : prisma.userMute.count({ where: { muterId: actorId } }),
  ]);

  const check = checkRelationshipChange({
    kind,
    actorId,
    targetId,
    alreadyExists: !!existing,
    currentCount,
  });
  if (!check.ok) return check;

  if (isBlock) {
    await prisma.$transaction([
      prisma.userBlock.upsert({
        where: { blockerId_blockedId: { blockerId: actorId, blockedId: targetId } },
        create: { blockerId: actorId, blockedId: targetId },
        update: {},
      }),
      prisma.follow.deleteMany({
        where: {
          OR: [
            { followerId: actorId, followingId: targetId },
            { followerId: targetId, followingId: actorId },
          ],
        },
      }),
    ]);
  } else {
    await prisma.$transaction([
      prisma.userMute.upsert({
        where: { muterId_mutedId: { muterId: actorId, mutedId: targetId } },
        create: { muterId: actorId, mutedId: targetId },
        update: {},
      }),
    ]);
  }

  // Both people's cached feeds change (they no longer see each other)
  await invalidateFollowerFeeds([actorId, targetId]);
  return { ok: true };
}

export async function removeRelationship(
  kind: RelationshipKind,
  actorId: string,
  targetId: string
): Promise<void> {
  if (kind === "block") {
    await prisma.userBlock.deleteMany({ where: { blockerId: actorId, blockedId: targetId } });
  } else {
    await prisma.userMute.deleteMany({ where: { muterId: actorId, mutedId: targetId } });
  }
  await invalidateFollowerFeeds([actorId, targetId]);
}
