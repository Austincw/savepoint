import { apiClient } from "./client";
import type {
  MobileUser,
  UserProfile,
  FollowUser,
  GameLogEntry,
  ReviewItem,
  ListItem,
  AchievementItem,
  PaginatedResponse,
  ExternalPlatform,
} from "@/types/api";

export async function getMe(): Promise<MobileUser> {
  const { data } = await apiClient.get<MobileUser>("/api/users/me");
  return data;
}

export async function updateMe(input: {
  displayName?: string;
  bio?: string;
  avatarUrl?: string;
}): Promise<MobileUser> {
  const { data } = await apiClient.patch<MobileUser>("/api/users/me", input);
  return data;
}

export async function getAvatarUploadUrl(): Promise<{
  uploadUrl: string;
  publicUrl: string;
}> {
  const { data } = await apiClient.get<{
    uploadUrl: string;
    publicUrl: string;
  }>("/api/users/me/avatar-upload-url");
  return data;
}

export async function getUserProfile(username: string): Promise<UserProfile> {
  const { data } = await apiClient.get<UserProfile>(
    `/api/users/${username}`
  );
  return data;
}

export async function toggleFollow(
  username: string
): Promise<{ following: boolean }> {
  const { data } = await apiClient.post<{ following: boolean }>(
    `/api/users/${username}/follow`
  );
  return data;
}

export async function getUserLogs(
  username: string,
  cursor?: string | null,
  status?: string
): Promise<PaginatedResponse<GameLogEntry>> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  if (status) params.set("status", status);
  const { data } = await apiClient.get<PaginatedResponse<GameLogEntry>>(
    `/api/users/${username}/logs?${params}`
  );
  return data;
}

export async function getUserReviews(
  username: string,
  cursor?: string | null
): Promise<PaginatedResponse<ReviewItem>> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  const { data } = await apiClient.get<PaginatedResponse<ReviewItem>>(
    `/api/users/${username}/reviews?${params}`
  );
  return data;
}

export async function getUserLists(
  username: string
): Promise<{ items: ListItem[] }> {
  const { data } = await apiClient.get<{ items: ListItem[] }>(
    `/api/users/${username}/lists`
  );
  return data;
}

export async function getUserFollowers(
  username: string,
  cursor?: string | null
): Promise<PaginatedResponse<FollowUser>> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  const { data } = await apiClient.get<PaginatedResponse<FollowUser>>(
    `/api/users/${username}/followers?${params}`
  );
  return data;
}

export async function getUserFollowing(
  username: string,
  cursor?: string | null
): Promise<PaginatedResponse<FollowUser>> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  const { data } = await apiClient.get<PaginatedResponse<FollowUser>>(
    `/api/users/${username}/following?${params}`
  );
  return data;
}

export async function getUserAchievements(
  username: string,
  platform?: ExternalPlatform | null,
  cursor?: string | null
): Promise<PaginatedResponse<AchievementItem>> {
  const params = new URLSearchParams();
  if (platform) params.set("platform", platform);
  if (cursor) params.set("cursor", cursor);
  const { data } = await apiClient.get<PaginatedResponse<AchievementItem>>(
    `/api/users/${username}/achievements?${params}`
  );
  return data;
}
