import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { MENTIONS_SELECT } from "@/lib/mentions";

// A single review with everything the review page needs. Callers must check
// canViewReview() before showing it: this returns private and deleted reviews too.
export const getReviewById = cache(async (id: string) => {
  return prisma.review.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      body: true,
      rating: true,
      hasSpoilers: true,
      publishedAt: true,
      isPrivate: true,
      deletedAt: true,
      user: {
        select: {
          id: true,
          username: true,
          displayName: true,
          name: true,
          avatarUrl: true,
          image: true,
        },
      },
      game: { select: { id: true, slug: true, title: true, coverUrl: true } },
      _count: { select: { likes: true, comments: true } },
      ...MENTIONS_SELECT,
    },
  });
});
