import { useAuthStore } from "@/store/auth-store";
import { router } from "expo-router";
import { unregisterPushToken } from "@/api/notifications";

export function useAuth() {
  const { user, accessToken, isLoading, login, logout, updateUser } =
    useAuthStore();

  const isAuthenticated = !!accessToken && !!user;
  const needsOnboarding = isAuthenticated && !user.username;

  async function handleLogout() {
    // Stop push notifications to this device while the session is still valid.
    // Best-effort: a network failure must not block logging out.
    await unregisterPushToken().catch(() => {});
    await logout();
    router.replace("/(auth)/login");
  }

  return {
    user,
    accessToken,
    isLoading,
    isAuthenticated,
    needsOnboarding,
    login,
    logout: handleLogout,
    updateUser,
  };
}
