import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useState } from "react";
import { router } from "expo-router";
import { checkUsername, setUsername } from "@/api/auth";
import { useAuthStore } from "@/store/auth-store";

export default function OnboardingScreen() {
  const [username, setUsernameInput] = useState("");
  const [checking, setChecking] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const updateUser = useAuthStore((s) => s.updateUser);

  async function handleCheck(value: string) {
    setUsernameInput(value);
    setAvailable(null);
    if (value.length < 3) return;
    const cleaned = value.replace(/[^a-zA-Z0-9_]/g, "");
    if (cleaned !== value) {
      setAvernameInput(cleaned);
      return;
    }
    setChecking(true);
    try {
      const result = await checkUsername(value);
      setAvailable(result.available);
    } catch {
      setAvailable(null);
    } finally {
      setChecking(false);
    }
  }

  function setAvernameInput(v: string) {
    setUsernameInput(v);
  }

  async function handleSave() {
    if (!available || username.length < 3) return;
    setSaving(true);
    try {
      await setUsername(username);
      updateUser({ username });
      router.replace("/(tabs)/feed");
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
        "Failed to save username.";
      Alert.alert("Error", msg);
    } finally {
      setSaving(false);
    }
  }

  const isValid = available === true && username.length >= 3;

  return (
    <View style={styles.container}>
      <View style={styles.inner}>
        <Text style={styles.title}>Choose a username</Text>
        <Text style={styles.subtitle}>
          This will be your public handle on Savepoint.
        </Text>

        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            placeholder="username"
            placeholderTextColor="#666"
            value={username}
            onChangeText={handleCheck}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={30}
          />
          {checking && (
            <ActivityIndicator
              style={styles.indicator}
              color="#3b82f6"
              size="small"
            />
          )}
        </View>

        {available === true && (
          <Text style={styles.available}>✓ Available</Text>
        )}
        {available === false && (
          <Text style={styles.taken}>✗ Already taken</Text>
        )}

        <TouchableOpacity
          style={[styles.button, !isValid && styles.buttonDisabled]}
          onPress={handleSave}
          disabled={!isValid || saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Continue</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0f0f10",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  inner: {
    gap: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: "#fff",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    color: "#666",
    marginBottom: 24,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  input: {
    flex: 1,
    backgroundColor: "#1a1a1e",
    borderWidth: 1,
    borderColor: "#2a2a2e",
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: "#fff",
    fontSize: 16,
  },
  indicator: {
    marginLeft: 12,
  },
  available: {
    color: "#22c55e",
    fontSize: 13,
    marginTop: 4,
  },
  taken: {
    color: "#ef4444",
    fontSize: 13,
    marginTop: 4,
  },
  button: {
    backgroundColor: "#3b82f6",
    borderRadius: 10,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 24,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
});
