"use server";

import { isBlockedEitherWay } from "@/server/queries/safety";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { recordActivity } from "@/server/queries/feed";
import { enqueueJob } from "@/server/jobs/queue";
import { invalidateUser } from "@/lib/cache";
import { invalidateAuthorFeeds } from "@/server/queries/feed";
import type { ActionResult } from "./log-game";
import type { ListType } from "@/lib/db";
import { guardAction } from "@/lib/action-guard";
import { guardList, guardListUpdate, withRelease } from "@/server/queries/content-guard";

// ============================================================
// Game List Server Actions
// ============================================================

const listSchema = z.object({
  title: z.string().min(1).max(120).trim(),
  description: z.string().max(2000).optional(),
  type: z.enum(["CUSTOM", "WISHLIST", "BACKLOG", "FAVORITES"]).default("CUSTOM"),
  isPublic: z.boolean().default(true),
  isRanked: z.boolean().default(false),
});

export type CreateListInput = z.infer<typeof listSchema>;

// For edits: only the fields that were sent. (listSchema.partial() would fill in the
// defaults, so editing a title would also make a private list public.)
const listUpdateSchema = z.object({
  title: listSchema.shape.title.optional(),
  description: listSchema.shape.description,
  type: z.enum(["CUSTOM", "WISHLIST", "BACKLOG", "FAVORITES"]).optional(),
  isPublic: z.boolean().optional(),
  isRanked: z.boolean().optional(),
});

// Create a new list
export async function createList(
  input: CreateListInput
): Promise<ActionResult<{ listId: string }>> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "You must be signed in." };

  const tooFast = await guardAction(session.user.id, "create");
  if (tooFast) return tooFast;

  const parsed = listSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Invalid input." };

  const { title, description, type, isPublic, isRanked } = parsed.data;

  try {
    // Anti-spam: refused text is never saved or announced
    const verdict = await guardList({ userId: session.user.id, title, description, isPublic });
    if (!verdict.ok) return { success: false, error: verdict.message };

    const list = await withRelease(verdict, () =>
      prisma.gameList.create({
        data: {
          userId: session.user.id,
          title,
          description: description ?? null,
          type: type as ListType,
          isPublic,
          isRanked,
        },
      })
    );

    if (isPublic) {
      await recordActivity({
        userId: session.user.id,
        type: "CREATE_LIST",
        listId: list.id,
        metadata: { title },
      });
    }

    if (session.user.username) invalidateUser(session.user.username);

    return { success: true, data: { listId: list.id } };
  } catch (error) {
    console.error("Failed to create list:", error);
    return { success: false, error: "Failed to create list. Please try again." };
  }
}

// Update list metadata
export async function updateList(
  listId: string,
  input: Partial<CreateListInput>
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "You must be signed in." };

  const tooFast = await guardAction(session.user.id);
  if (tooFast) return tooFast;

  const list = await prisma.gameList.findUnique({
    where: { id: listId },
    select: { userId: true, title: true, description: true, isPublic: true },
  });

  if (!list || list.userId !== session.user.id) {
    return { success: false, error: "List not found." };
  }

  const parsed = listUpdateSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Invalid input." };

  try {
    // Anti-spam: check the list as it will be after this edit
    const verdict = await guardListUpdate(session.user.id, list, parsed.data);
    if (!verdict.ok) return { success: false, error: verdict.message };

    // Write only if the list is still as it was when it was checked (two edits at once
    // must not both pass the check against the same old text)
    const written = await withRelease(verdict, () =>
      prisma.gameList.updateMany({
        where: {
          id: listId,
          userId: session.user.id,
          title: list.title,
          description: list.description,
          isPublic: list.isPublic,
        },
        data: {
          ...parsed.data,
          type: parsed.data.type as ListType | undefined,
          updatedAt: new Date(),
        },
      })
    );
    if (written.count === 0) {
      await verdict.release();
      return { success: false, error: "This list was changed somewhere else. Please reload and try again." };
    }

    if (parsed.data.isPublic === false) await invalidateAuthorFeeds(session.user.id);
    if (session.user.username) invalidateUser(session.user.username);
    return { success: true, data: undefined };
  } catch (error) {
    console.error("Failed to update list:", error);
    return { success: false, error: "Failed to update list." };
  }
}

// Delete a list
export async function deleteList(listId: string): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "You must be signed in." };

  const tooFast = await guardAction(session.user.id);
  if (tooFast) return tooFast;

  const list = await prisma.gameList.findUnique({
    where: { id: listId },
    select: { userId: true },
  });

  if (!list || list.userId !== session.user.id) {
    return { success: false, error: "List not found." };
  }

  try {
    await prisma.gameList.delete({ where: { id: listId } });
    await invalidateAuthorFeeds(session.user.id);
    if (session.user.username) invalidateUser(session.user.username);
    return { success: true, data: undefined };
  } catch (error) {
    console.error("Failed to delete list:", error);
    return { success: false, error: "Failed to delete list." };
  }
}

// Add a game to a list
export async function addGameToList(
  listId: string,
  gameId: string,
  note?: string
): Promise<ActionResult<{ entryId: string }>> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "You must be signed in." };

  const tooFast = await guardAction(session.user.id);
  if (tooFast) return tooFast;

  // Validate and sanitize the optional note field
  const safeNote = note ? note.trim().slice(0, 500) : null;

  const list = await prisma.gameList.findUnique({
    where: { id: listId },
    select: { userId: true, isPublic: true, title: true, _count: { select: { entries: true } } },
  });

  if (!list || list.userId !== session.user.id) {
    return { success: false, error: "List not found." };
  }

  try {
    const entry = await prisma.gameListEntry.upsert({
      where: { listId_gameId: { listId, gameId } },
      create: {
        listId,
        gameId,
        note: safeNote,
        position: list._count.entries + 1,
      },
      update: {
        note: safeNote,
      },
    });

    // Record activity for public lists
    if (list.isPublic) {
      await recordActivity({
        userId: session.user.id,
        type: "ADD_TO_LIST",
        gameId,
        listId,
        metadata: { listTitle: list.title },
      });
    }

    return { success: true, data: { entryId: entry.id } };
  } catch (error) {
    console.error("Failed to add game to list:", error);
    return { success: false, error: "Failed to add game to list." };
  }
}

// Remove a game from a list
export async function removeGameFromList(
  listId: string,
  gameId: string
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "You must be signed in." };

  const tooFast = await guardAction(session.user.id);
  if (tooFast) return tooFast;

  const list = await prisma.gameList.findUnique({
    where: { id: listId },
    select: { userId: true },
  });

  if (!list || list.userId !== session.user.id) {
    return { success: false, error: "List not found." };
  }

  try {
    await prisma.gameListEntry.delete({
      where: { listId_gameId: { listId, gameId } },
    });
    return { success: true, data: undefined };
  } catch {
    return { success: false, error: "Game not found in list." };
  }
}

// Toggle like on a list
export async function toggleListLike(
  listId: string
): Promise<ActionResult<{ liked: boolean }>> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "You must be signed in." };

  const tooFast = await guardAction(session.user.id);
  if (tooFast) return tooFast;

  const userId = session.user.id;

  try {
    const existing = await prisma.gameListLike.findUnique({
      where: { userId_listId: { userId, listId } },
    });

    if (existing) {
      await prisma.gameListLike.delete({
        where: { userId_listId: { userId, listId } },
      });
      return { success: true, data: { liked: false } };
    }

    // Verify the list exists and is public before allowing a like
    const list = await prisma.gameList.findUnique({
      where: { id: listId },
      select: { userId: true, title: true, isPublic: true },
    });

    if (!list || !list.isPublic) {
      return { success: false, error: "List not found." };
    }

    if (list.userId !== userId && (await isBlockedEitherWay(userId, list.userId))) {
      return { success: false, error: "List not found." };
    }

    await prisma.gameListLike.create({ data: { userId, listId } });

    // Notify the list author
    const liker = await prisma.user.findUnique({
      where: { id: userId },
      select: { username: true, displayName: true, name: true, avatarUrl: true, image: true },
    });

    if (list.userId !== userId) {
      await enqueueJob({
        type: "send-notification",
        payload: {
          recipientId: list.userId,
          type: "LIST_LIKED",
          actorId: userId,
          actorName: liker?.displayName ?? liker?.name ?? liker?.username ?? "Someone",
          actorAvatar: liker?.avatarUrl ?? liker?.image ?? undefined,
          message: `liked your list "${list.title}"`,
          linkUrl: `/lists/${listId}`,
        },
      });
    }

    return { success: true, data: { liked: true } };
  } catch (error) {
    console.error("Failed to toggle list like:", error);
    return { success: false, error: "Failed to update." };
  }
}

// Reorder entries in a ranked list
export async function reorderListEntries(
  listId: string,
  orderedEntryIds: string[]
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user?.id) return { success: false, error: "You must be signed in." };

  const tooFast = await guardAction(session.user.id);
  if (tooFast) return tooFast;

  const list = await prisma.gameList.findUnique({
    where: { id: listId },
    select: { userId: true, isRanked: true },
  });

  if (!list || list.userId !== session.user.id) {
    return { success: false, error: "List not found." };
  }

  if (!list.isRanked) {
    return { success: false, error: "List is not ranked." };
  }

  try {
    // Verify all submitted entry IDs actually belong to this list
    const validEntries = await prisma.gameListEntry.findMany({
      where: { listId },
      select: { id: true },
    });
    const validIds = new Set(validEntries.map((e) => e.id));
    if (!orderedEntryIds.every((id) => validIds.has(id))) {
      return { success: false, error: "Invalid entry IDs." };
    }

    // Update positions in parallel
    await Promise.all(
      orderedEntryIds.map((entryId, idx) =>
        prisma.gameListEntry.update({
          where: { id: entryId },
          data: { position: idx + 1 },
        })
      )
    );

    if (session.user.username) invalidateUser(session.user.username);
    return { success: true, data: undefined };
  } catch (error) {
    console.error("Failed to reorder list:", error);
    return { success: false, error: "Failed to reorder." };
  }
}
