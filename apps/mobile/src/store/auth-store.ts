import { create } from "zustand";
import * as SecureStore from "expo-secure-store";
import { jwtDecode } from "jwt-decode";
import type { MobileUser } from "@/types/api";
import { refreshAccessToken } from "@/api/auth";

interface JwtPayload {
  id: string;
  email: string;
  username?: string | null;
  displayName?: string | null;
  exp: number;
}

interface AuthState {
  user: MobileUser | null;
  accessToken: string | null;
  isLoading: boolean;
  // Actions
  login: (tokens: {
    accessToken: string;
    refreshToken: string;
    user: MobileUser;
  }) => Promise<void>;
  logout: () => Promise<void>;
  rehydrate: () => Promise<void>;
  updateUser: (updates: Partial<MobileUser>) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
  isLoading: true,

  login: async ({ accessToken, refreshToken, user }) => {
    await SecureStore.setItemAsync("accessToken", accessToken);
    await SecureStore.setItemAsync("refreshToken", refreshToken);
    set({ user, accessToken, isLoading: false });
  },

  logout: async () => {
    await SecureStore.deleteItemAsync("accessToken");
    await SecureStore.deleteItemAsync("refreshToken");
    set({ user: null, accessToken: null });
  },

  rehydrate: async () => {
    set({ isLoading: true });
    try {
      let token = await SecureStore.getItemAsync("accessToken");

      if (token) {
        // Check expiry
        const decoded = jwtDecode<JwtPayload>(token);
        const isExpired = decoded.exp * 1000 < Date.now() + 60_000; // 1min buffer

        if (isExpired) {
          const refreshToken = await SecureStore.getItemAsync("refreshToken");
          if (!refreshToken) throw new Error("No refresh token");

          const refreshed = await refreshAccessToken(refreshToken);
          token = refreshed.accessToken;
          await SecureStore.setItemAsync("accessToken", token);
        }

        // Build user from JWT claims
        const decoded2 = jwtDecode<JwtPayload>(token);
        const user: MobileUser = {
          id: decoded2.id,
          email: decoded2.email,
          username: decoded2.username ?? null,
          displayName: decoded2.displayName ?? null,
          name: null,
          image: null,
          avatarUrl: null,
          bio: null,
        };

        set({ user, accessToken: token });
      }
    } catch {
      // Token invalid or expired and refresh failed — stay logged out
      await SecureStore.deleteItemAsync("accessToken");
      await SecureStore.deleteItemAsync("refreshToken");
      set({ user: null, accessToken: null });
    } finally {
      set({ isLoading: false });
    }
  },

  updateUser: (updates) => {
    const current = get().user;
    if (!current) return;
    set({ user: { ...current, ...updates } });
  },
}));
