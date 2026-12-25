import { prisma } from "@/lib/prisma";

export const MAX_MENTION_SUGGESTIONS = 6;

export interface MentionSuggestion {
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}

// People to offer while someone types "@abc": those they follow first, then anyone else
// whose username starts with it, each group in alphabetical order. Never the person typing,
// nor anyone blocked either way. `prefix` must already be checked (a-z, 0-9, underscore).
export async function getMentionSuggestions(me: string, prefix: string): Promise<MentionSuggestion[]> {
  // An underscore means "any character" in a database prefix search, so it is escaped
  const startsWith = prefix.replace(/_/g, "\\_");

  const find = (followed: boolean, take: number) =>
    prisma.user.findMany({
      where: {
        username: { startsWith },
        id: { not: me },
        blocksMade: { none: { blockedId: me } },
        blockedBy: { none: { blockerId: me } },
        followers: followed ? { some: { followerId: me } } : { none: { followerId: me } },
      },
      orderBy: { username: "asc" },
      take,
      select: { username: true, displayName: true, name: true, avatarUrl: true, image: true },
    });

  const followed = await find(true, MAX_MENTION_SUGGESTIONS);
  const room = MAX_MENTION_SUGGESTIONS - followed.length;
  const others = room > 0 ? await find(false, room) : [];

  return [...followed, ...others].flatMap((u) =>
    u.username
      ? [{ username: u.username, displayName: u.displayName ?? u.name, avatarUrl: u.avatarUrl ?? u.image }]
      : []
  );
}
