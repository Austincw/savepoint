import { prisma } from "@/lib/prisma";
import { enqueueJob } from "@/server/jobs/queue";
import { resolveMentions } from "./resolve";

// Keeps a review's mentions in step with its text after it is created or edited:
// new people are saved and notified, people no longer mentioned are removed, people
// already mentioned are not told again. Making a review private drops its mentions.
// This never throws: a problem with mentions must not fail the review itself.
export async function syncReviewMentions(input: {
  reviewId: string;
  authorId: string;
  gameId: string;
  text: string;
  isPrivate: boolean;
}): Promise<void> {
  try {
    const { reviewId, authorId } = input;
    const mentioned = await resolveMentions({ authorId, text: input.text, visible: !input.isPrivate });

    if (mentioned.length === 0) {
      // Nobody (any more): clear without reading what was there
      await prisma.reviewMention.deleteMany({ where: { reviewId } });
      return;
    }

    const before = await prisma.reviewMention.findMany({ where: { reviewId }, select: { mentionedUserId: true } });
    const alreadyMentioned = new Set(before.map((m) => m.mentionedUserId));

    await prisma.reviewMention.deleteMany({
      where: { reviewId, mentionedUserId: { notIn: mentioned.map((m) => m.userId) } },
    });
    for (const m of mentioned) {
      await prisma.reviewMention.upsert({
        where: { reviewId_mentionedUserId: { reviewId, mentionedUserId: m.userId } },
        create: { reviewId, mentionedUserId: m.userId, handle: m.handle },
        update: { handle: m.handle }, // same person under a new name keeps the link working
      });
    }

    const fresh = mentioned.filter((m) => !alreadyMentioned.has(m.userId));
    if (fresh.length === 0) return;

    const [author, game] = await Promise.all([
      prisma.user.findUnique({
        where: { id: authorId },
        select: { username: true, displayName: true, name: true, avatarUrl: true, image: true },
      }),
      prisma.game.findUnique({ where: { id: input.gameId }, select: { title: true } }),
    ]);
    const actorName = author?.displayName ?? author?.name ?? author?.username ?? "Someone";

    const results = await Promise.allSettled(
      fresh.map((m) =>
        enqueueJob({
          type: "send-notification",
          payload: {
            recipientId: m.userId,
            type: "MENTIONED",
            actorId: authorId,
            actorName,
            actorAvatar: author?.avatarUrl ?? author?.image ?? undefined,
            message: `mentioned you in a review of ${game?.title ?? "a game"}`,
            linkUrl: `/reviews/${reviewId}`,
          },
        })
      )
    );
    for (const r of results) if (r.status === "rejected") console.error("[reviews] mention notification failed:", r.reason);
  } catch (err) {
    console.error("[reviews] could not sync mentions:", err);
  }
}
