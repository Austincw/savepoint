import { Tabs, router } from "expo-router";
import { useEffect } from "react";
import { useAuthStore } from "@/store/auth-store";

export default function TabsLayout() {
  const { user, accessToken, isLoading } = useAuthStore();

  // Guard: redirect to login if not authenticated
  useEffect(() => {
    if (isLoading) return;
    if (!accessToken) {
      router.replace("/(auth)/login");
    } else if (!user?.username) {
      router.replace("/(auth)/onboarding");
    }
  }, [isLoading, accessToken, user]);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: "#141418",
          borderTopColor: "#1e1e22",
          borderTopWidth: 1,
          paddingBottom: 4,
        },
        tabBarActiveTintColor: "#3b82f6",
        tabBarInactiveTintColor: "#666",
        tabBarLabelStyle: { fontSize: 11 },
        tabBarIcon: () => null,
      }}
    >
      <Tabs.Screen name="feed" options={{ title: "Feed" }} />
      <Tabs.Screen name="games" options={{ title: "Games" }} />
      <Tabs.Screen name="lists" options={{ title: "Lists" }} />
      <Tabs.Screen name="search" options={{ title: "Search" }} />
      <Tabs.Screen name="notifications" options={{ title: "Notifications" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
    </Tabs>
  );
}
