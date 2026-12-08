"use server";

import { z } from "zod";
import { auth } from "@/lib/auth";
import { buildPaginatedResult, decodeCursor } from "@/lib/pagination";
import { getUserGameLogs, PROFILE_LOGS_PAGE_SIZE } from "@/server/queries/users";

const schema = z.object({ userId: z.string().cuid(), cursor: z.string().max(100) });

// "Load more" on a profile's Logs tab
export async function loadProfileLogs(input: { userId: string; cursor: string }) {
  const { userId, cursor } = schema.parse(input);
  const date = decodeCursor(cursor);
  if (!date) return { items: [], nextCursor: null, hasMore: false };

  // Decided here from the session, never from the client
  const session = await auth();
  const logs = await getUserGameLogs(userId, {
    cursor: date,
    includePrivate: session?.user?.id === userId,
  });
  return buildPaginatedResult(logs, PROFILE_LOGS_PAGE_SIZE);
}
