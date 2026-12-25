import { prisma } from "@/lib/prisma";
import { hiddenUserIds } from "@/lib/safety";

const personSelect = {
  id: true,
  username: true,
  displayName: true,
  name: true,
  avatarUrl: true,
  image: true,
} as const;

// Everyone whose content this viewer should not see (blocks both ways + their mutes).
export async function getHiddenUserIds(viewerId: string | null | undefined): Promise<string[]> {
  if (!viewerId) return [];

  const [blocks, mutes] = await Promise.all([
    prisma.userBlock.findMany({
      where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
      select: { blockerId: true, blockedId: true },
    }),
    prisma.userMute.findMany({ where: { muterId: viewerId }, select: { mutedId: true } }),
  ]);

  return [
    ...hiddenUserIds({
      blocked: blocks.filter((b) => b.blockerId === viewerId).map((b) => b.blockedId),
      blockedBy: blocks.filter((b) => b.blockedId === viewerId).map((b) => b.blockerId),
      muted: mutes.map((m) => m.mutedId),
    }),
  ];
}

// True when either person has blocked the other
export async function isBlockedEitherWay(a: string, b: string): Promise<boolean> {
  const block = await prisma.userBlock.findFirst({
    where: {
      OR: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    },
    select: { blockerId: true },
  });
  return !!block;
}

// Which of these people are blocked with `me`, in either direction, in one query
export async function getBlockedEitherWayIds(me: string, others: readonly string[]): Promise<Set<string>> {
  if (others.length === 0) return new Set();
  const rows = await prisma.userBlock.findMany({
    where: {
      OR: [
        { blockerId: me, blockedId: { in: [...others] } },
        { blockedId: me, blockerId: { in: [...others] } },
      ],
    },
    select: { blockerId: true, blockedId: true },
  });
  return new Set(rows.map((r) => (r.blockerId === me ? r.blockedId : r.blockerId)));
}

// A notification is dropped when the two are blocked either way, or the RECIPIENT muted the actor.
// (A mute is one-way: the actor muting the recipient changes nothing for the recipient.)
export async function shouldSuppressNotification(recipientId: string, actorId: string): Promise<boolean> {
  const [blocked, muted] = await Promise.all([
    isBlockedEitherWay(recipientId, actorId),
    prisma.userMute.findFirst({
      where: { muterId: recipientId, mutedId: actorId },
      select: { muterId: true },
    }),
  ]);
  return blocked || !!muted;
}

// The settings list: only the user's own blocks and mutes
export async function getBlockedAndMuted(userId: string) {
  const [blocks, mutes] = await Promise.all([
    prisma.userBlock.findMany({
      where: { blockerId: userId },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, blocked: { select: personSelect } },
    }),
    prisma.userMute.findMany({
      where: { muterId: userId },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, muted: { select: personSelect } },
    }),
  ]);

  return {
    blocked: blocks.map((b) => ({ ...b.blocked, since: b.createdAt })),
    muted: mutes.map((m) => ({ ...m.muted, since: m.createdAt })),
  };
}

// What the viewer themselves did to this person (never whether the person blocked the viewer)
export async function getRelationshipState(viewerId: string, targetId: string) {
  const [block, mute] = await Promise.all([
    prisma.userBlock.findFirst({
      where: { blockerId: viewerId, blockedId: targetId },
      select: { blockerId: true },
    }),
    prisma.userMute.findFirst({
      where: { muterId: viewerId, mutedId: targetId },
      select: { muterId: true },
    }),
  ]);
  return { blocked: !!block, muted: !!mute };
}
