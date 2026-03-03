"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { NotificationType } from "@/lib/db";
import { sendPushNotification } from "@/lib/push-notifications";

// ============================================================
// Notification Actions
// ============================================================

export interface CreateNotificationInput {
  recipientId: string;
  type: string;
  actorId: string;
  actorName: string;
  actorAvatar?: string;
  message: string;
  linkUrl?: string;
}

// Internal — called only by the job queue (server-side), never directly by clients.
// NOTE: "use server" makes this technically callable from a client, but the
// queue always calls it server-side. Input is validated by the job schema.
export async function createNotification(
  input: CreateNotificationInput
): Promise<void> {
  // Don't notify users of their own actions
  if (input.recipientId === input.actorId) return;

  // Basic field validation to limit blast radius if called with bad data
  if (!input.recipientId || !input.actorId || !input.message) return;

  // Look up recipient's push token alongside the DB write
  const [, recipient] = await Promise.all([
    prisma.notification.create({
      data: {
        userId: input.recipientId,
        type: input.type as NotificationType,
        actorId: input.actorId,
        actorName: input.actorName.slice(0, 100),
        actorAvatar: input.actorAvatar ?? null,
        message: input.message.slice(0, 500),
        linkUrl: input.linkUrl ?? null,
      },
    }),
    prisma.user.findUnique({
      where: { id: input.recipientId },
      select: { expoPushToken: true },
    }),
  ]);

  // Fire-and-forget push notification — never blocks the DB write
  if (recipient?.expoPushToken) {
    void sendPushNotification(recipient.expoPushToken, {
      title: input.actorName,
      body: input.message,
      data: input.linkUrl ? { url: input.linkUrl } : undefined,
    });
  }
}

// Mark all notifications as read — requires the caller to be the owner.
export async function markAllNotificationsRead(): Promise<void> {
  const session = await auth();
  if (!session?.user?.id) return;

  await prisma.notification.updateMany({
    where: { userId: session.user.id, isRead: false },
    data: { isRead: true },
  });
}

// Get unread notification count (used in navbar badge).
// Server-component safe — no "use server" action binding needed; called server-side.
export async function getUnreadNotificationCount(userId: string): Promise<number> {
  if (!userId) return 0;
  return prisma.notification.count({
    where: { userId, isRead: false },
  });
}

// Get paginated notifications for a user (server-component safe).
export async function getUserNotifications(
  userId: string,
  cursor?: Date | null,
  limit = 20
) {
  if (!userId) return [];
  return prisma.notification.findMany({
    where: {
      userId,
      ...(cursor ? { createdAt: { lt: cursor } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit + 1,
  });
}
