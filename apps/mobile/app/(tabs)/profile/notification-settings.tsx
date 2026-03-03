import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useState, useEffect } from "react";
import * as Notifications from "expo-notifications";
import { useAuthStore } from "@/store/auth-store";
import { apiClient } from "@/api/client";

interface NotificationSetting {
  key: string;
  label: string;
  description: string;
}

const SETTINGS: NotificationSetting[] = [
  {
    key: "likes",
    label: "Likes",
    description: "When someone likes your review or list",
  },
  {
    key: "follows",
    label: "New Followers",
    description: "When someone follows you",
  },
  {
    key: "reviews",
    label: "Review Activity",
    description: "When someone comments on your review",
  },
  {
    key: "achievements",
    label: "Achievement Unlocks",
    description: "When your linked accounts sync new achievements",
  },
];

export default function NotificationSettingsScreen() {
  const { user } = useAuthStore();
  const [permissionStatus, setPermissionStatus] = useState<string | null>(null);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [checkingPermission, setCheckingPermission] = useState(true);

  // Local preference toggles (stored in component state for now)
  const [prefs, setPrefs] = useState<Record<string, boolean>>({
    likes: true,
    follows: true,
    reviews: true,
    achievements: true,
  });

  useEffect(() => {
    checkPermissions();
  }, []);

  async function checkPermissions() {
    setCheckingPermission(true);
    const { status } = await Notifications.getPermissionsAsync();
    setPermissionStatus(status);
    setPushEnabled(status === "granted");
    setCheckingPermission(false);
  }

  async function handleTogglePush(value: boolean) {
    if (value) {
      // Request permission
      const { status } = await Notifications.requestPermissionsAsync();
      setPermissionStatus(status);
      if (status !== "granted") {
        Alert.alert(
          "Permission Required",
          "To enable push notifications, please allow notifications for Savepoint in your device Settings.",
          [{ text: "OK" }]
        );
        return;
      }

      // Register token
      try {
        const tokenResult = await Notifications.getExpoPushTokenAsync();
        await apiClient.post("/api/notifications/push-token", {
          token: tokenResult.data,
        });
        setPushEnabled(true);
      } catch {
        Alert.alert("Error", "Could not register for push notifications.");
      }
    } else {
      // Disable: clear token from server
      try {
        await apiClient.post("/api/notifications/push-token", { token: null });
      } catch {
        // best effort
      }
      setPushEnabled(false);
      Alert.alert(
        "Notifications Disabled",
        "You can re-enable notifications in the app or your device Settings."
      );
    }
  }

  if (checkingPermission) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#3b82f6" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
      {/* Push toggle */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Push Notifications</Text>
        <View style={styles.row}>
          <View style={styles.rowContent}>
            <Text style={styles.rowLabel}>Enable Push Notifications</Text>
            <Text style={styles.rowDescription}>
              {permissionStatus === "denied"
                ? "Notifications are blocked. Enable in device Settings > Savepoint."
                : "Receive alerts on your device for account activity"}
            </Text>
          </View>
          <Switch
            value={pushEnabled}
            onValueChange={handleTogglePush}
            trackColor={{ false: "#2a2a2e", true: "#1a3a6a" }}
            thumbColor={pushEnabled ? "#3b82f6" : "#666"}
            disabled={permissionStatus === "denied"}
          />
        </View>
      </View>

      {/* Per-type preferences (shown only when push is enabled) */}
      {pushEnabled && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Notify Me When</Text>
          {SETTINGS.map((setting, i) => (
            <View
              key={setting.key}
              style={[
                styles.row,
                i < SETTINGS.length - 1 && styles.rowBorder,
              ]}
            >
              <View style={styles.rowContent}>
                <Text style={styles.rowLabel}>{setting.label}</Text>
                <Text style={styles.rowDescription}>{setting.description}</Text>
              </View>
              <Switch
                value={prefs[setting.key] ?? true}
                onValueChange={(val) =>
                  setPrefs((prev) => ({ ...prev, [setting.key]: val }))
                }
                trackColor={{ false: "#2a2a2e", true: "#1a3a6a" }}
                thumbColor={prefs[setting.key] ? "#3b82f6" : "#666"}
              />
            </View>
          ))}
        </View>
      )}

      {/* In-app notifications note */}
      <View style={styles.infoBox}>
        <Text style={styles.infoText}>
          In-app notifications are always enabled and available in the
          Notifications tab regardless of push settings.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f0f10" },
  loading: {
    flex: 1,
    backgroundColor: "#0f0f10",
    justifyContent: "center",
    alignItems: "center",
  },
  section: {
    marginTop: 24,
    marginHorizontal: 16,
    backgroundColor: "#141418",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#1e1e22",
    overflow: "hidden",
  },
  sectionTitle: {
    color: "#666",
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: "#1e1e22",
  },
  rowContent: { flex: 1 },
  rowLabel: { color: "#fff", fontSize: 15, fontWeight: "500" },
  rowDescription: { color: "#666", fontSize: 12, marginTop: 2, lineHeight: 16 },
  infoBox: {
    marginTop: 16,
    marginHorizontal: 16,
    backgroundColor: "#141418",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#1e1e22",
    padding: 14,
  },
  infoText: { color: "#666", fontSize: 12, lineHeight: 18 },
});
