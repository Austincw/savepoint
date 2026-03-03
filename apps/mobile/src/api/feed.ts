import { apiClient } from "./client";
import type { ActivityItem, PaginatedResponse } from "@/types/api";

export async function getFeed(
  cursor?: string | null
): Promise<PaginatedResponse<ActivityItem>> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  const { data } = await apiClient.get<PaginatedResponse<ActivityItem>>(
    `/api/feed?${params}`
  );
  return data;
}
