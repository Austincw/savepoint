import { apiClient } from "./client";
import type { ExternalPlatform, PlatformAccount } from "@/types/api";

export async function getPlatformAccounts(): Promise<{
  accounts: PlatformAccount[];
}> {
  const { data } = await apiClient.get<{ accounts: PlatformAccount[] }>(
    "/api/platform-accounts"
  );
  return data;
}

export async function unlinkPlatformAccount(
  platform: ExternalPlatform
): Promise<void> {
  await apiClient.delete(
    `/api/platform-accounts/${platform.toLowerCase()}`
  );
}

export async function togglePlatformAccountVisibility(
  platform: ExternalPlatform,
  isPublic: boolean
): Promise<void> {
  await apiClient.patch(
    `/api/platform-accounts/${platform.toLowerCase()}/visibility`,
    { isPublic }
  );
}

export async function linkSteamAccount(steamId: string): Promise<void> {
  await apiClient.post("/api/platform-accounts/steam", { steamId });
}

export async function linkPsnAccount(psnUsername: string): Promise<void> {
  await apiClient.post("/api/platform-accounts/psn", { psnUsername });
}

export async function linkXboxAccount(gamertag: string): Promise<void> {
  await apiClient.post("/api/platform-accounts/xbox", { gamertag });
}
