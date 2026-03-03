import { apiClient } from "./client";
import type { ReviewItem } from "@/types/api";

export async function createReview(input: {
  gameSlug: string;
  body: string;
  rating?: number | null;
  hasSpoilers?: boolean;
}): Promise<ReviewItem> {
  const { data } = await apiClient.post<ReviewItem>("/api/reviews", input);
  return data;
}

export async function deleteReview(id: string): Promise<void> {
  await apiClient.delete(`/api/reviews/${id}`);
}

export async function toggleReviewLike(
  id: string
): Promise<{ liked: boolean; count: number }> {
  const { data } = await apiClient.post<{ liked: boolean; count: number }>(
    `/api/reviews/${id}/like`
  );
  return data;
}
