import { useAuthStore } from "@/store/auth-store";
import { router } from "expo-router";

export function useAuth() {
  const { user, accessToken, isLoading, login, logout, updateUser } =
    useAuthStore();

  const isAuthenticated = !!accessToken && !!user;
  const needsOnboarding = isAuthenticated && !user.username;

  async function handleLogout() {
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
