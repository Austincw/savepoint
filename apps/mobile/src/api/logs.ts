import { apiClient } from "./client";
import type { CompletionStatus, GameLogEntry } from "@/types/api";

export interface LogGameInput {
  gameSlug: string;
  status: CompletionStatus;
  rating?: number | null;
  playtimeMinutes?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  isPrivate?: boolean;
  platformIds?: string[];
}

export async function logGame(input: LogGameInput): Promise<GameLogEntry> {
  const { data } = await apiClient.post<GameLogEntry>("/api/logs", input);
  return data;
}

export async function getMyLogForGame(
  gameSlug: string
): Promise<GameLogEntry | null> {
  const { data } = await apiClient.get<GameLogEntry | null>(
    `/api/logs?gameSlug=${encodeURIComponent(gameSlug)}`
  );
  return data;
}

export async function deleteLog(id: string): Promise<void> {
  await apiClient.delete(`/api/logs/${id}`);
}
