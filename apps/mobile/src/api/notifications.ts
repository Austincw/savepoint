import { apiClient } from "./client";
import type { NotificationItem, PaginatedResponse } from "@/types/api";

export async function getNotifications(
  cursor?: string | null
): Promise<PaginatedResponse<NotificationItem> & { unreadCount: number }> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  const { data } = await apiClient.get(
    `/api/notifications?${params}`
  );
  return data;
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiClient.post("/api/notifications/read-all");
}

export async function registerPushToken(token: string): Promise<void> {
  await apiClient.post("/api/notifications/push-token", { token });
}

export async function unregisterPushToken(): Promise<void> {
  await apiClient.delete("/api/notifications/push-token");
}
