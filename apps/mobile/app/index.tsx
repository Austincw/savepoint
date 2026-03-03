import { useEffect } from "react";
import { View, ActivityIndicator } from "react-native";
import { router } from "expo-router";
import { useAuthStore } from "@/store/auth-store";

export default function Index() {
  const { user, accessToken, isLoading } = useAuthStore();

  useEffect(() => {
    if (isLoading) return;

    if (accessToken && user) {
      if (!user.username) {
        router.replace("/(auth)/onboarding");
      } else {
        router.replace("/(tabs)/feed");
      }
    } else {
      router.replace("/(auth)/login");
    }
  }, [isLoading, user, accessToken]);

  return (
    <View style={{ flex: 1, backgroundColor: "#0f0f10", justifyContent: "center", alignItems: "center" }}>
      <ActivityIndicator color="#3b82f6" size="large" />
    </View>
  );
}
