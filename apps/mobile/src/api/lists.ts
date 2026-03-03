import { apiClient } from "./client";
import type { ListItem, PaginatedResponse } from "@/types/api";

export async function getLists(params?: {
  mine?: boolean;
  cursor?: string | null;
}): Promise<PaginatedResponse<ListItem>> {
  const p = new URLSearchParams();
  if (params?.mine) p.set("mine", "true");
  if (params?.cursor) p.set("cursor", params.cursor);
  const { data } = await apiClient.get<PaginatedResponse<ListItem>>(
    `/api/lists?${p}`
  );
  return data;
}

export async function getList(id: string): Promise<ListItem> {
  const { data } = await apiClient.get<ListItem>(`/api/lists/${id}`);
  return data;
}

export async function createList(input: {
  title: string;
  description?: string;
  isRanked?: boolean;
  isPrivate?: boolean;
}): Promise<ListItem> {
  const { data } = await apiClient.post<ListItem>("/api/lists", input);
  return data;
}

export async function updateList(
  id: string,
  input: {
    title?: string;
    description?: string;
    isRanked?: boolean;
    isPrivate?: boolean;
  }
): Promise<ListItem> {
  const { data } = await apiClient.patch<ListItem>(`/api/lists/${id}`, input);
  return data;
}

export async function deleteList(id: string): Promise<void> {
  await apiClient.delete(`/api/lists/${id}`);
}

export async function toggleListLike(
  id: string
): Promise<{ liked: boolean; count: number }> {
  const { data } = await apiClient.post<{ liked: boolean; count: number }>(
    `/api/lists/${id}/like`
  );
  return data;
}

export async function addGameToList(
  listId: string,
  gameId: string
): Promise<void> {
  await apiClient.post(`/api/lists/${listId}/entries`, { gameId });
}

export async function removeGameFromList(
  listId: string,
  gameId: string
): Promise<void> {
  await apiClient.delete(`/api/lists/${listId}/entries/${gameId}`);
}

export async function reorderListEntries(
  listId: string,
  entries: { gameId: string; position: number }[]
): Promise<void> {
  await apiClient.patch(`/api/lists/${listId}/entries/reorder`, { entries });
}
