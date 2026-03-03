import { apiClient } from "./client";
import type { AuthTokenResponse, RefreshResponse } from "@/types/api";

export async function loginWithCredentials(
  email: string,
  password: string
): Promise<AuthTokenResponse> {
  const { data } = await apiClient.post<AuthTokenResponse>(
    "/api/mobile/auth/login",
    { email, password }
  );
  return data;
}

export async function refreshAccessToken(
  refreshToken: string
): Promise<RefreshResponse> {
  const { data } = await apiClient.post<RefreshResponse>(
    "/api/mobile/auth/refresh",
    { refreshToken }
  );
  return data;
}

export async function loginWithOAuth(
  provider: "google" | "discord" | "twitch",
  code: string,
  redirectUri: string
): Promise<AuthTokenResponse> {
  const { data } = await apiClient.post<AuthTokenResponse>(
    "/api/mobile/auth/oauth",
    { provider, code, redirectUri }
  );
  return data;
}

export async function checkUsername(
  username: string
): Promise<{ available: boolean }> {
  const { data } = await apiClient.get<{ available: boolean }>(
    `/api/auth/check-username?username=${encodeURIComponent(username)}`
  );
  return data;
}

export async function setUsername(username: string): Promise<void> {
  await apiClient.post("/api/auth/set-username", { username });
}
