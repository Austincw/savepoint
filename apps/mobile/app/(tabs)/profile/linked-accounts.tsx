import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getPlatformAccounts,
  linkSteamAccount,
  linkPsnAccount,
  linkXboxAccount,
  unlinkPlatformAccount,
  togglePlatformAccountVisibility,
} from "@/api/platform-accounts";
import type { ExternalPlatform, PlatformAccount } from "@/types/api";

interface PlatformConfig {
  id: ExternalPlatform;
  label: string;
  icon: string;
  placeholder: string;
  helpText: string;
}

const PLATFORMS: PlatformConfig[] = [
  {
    id: "STEAM",
    label: "Steam",
    icon: "🎮",
    placeholder: "Steam ID (e.g. 76561198012345678)",
    helpText: "Find your Steam ID at steamid.io",
  },
  {
    id: "PSN",
    label: "PlayStation Network",
    icon: "🎮",
    placeholder: "PSN username",
    helpText: "Enter your PSN Online ID",
  },
  {
    id: "XBOX",
    label: "Xbox",
    icon: "🎮",
    placeholder: "Xbox gamertag",
    helpText: "Enter your Xbox Gamertag",
  },
];

function PlatformRow({
  config,
  account,
  onLink,
  onUnlink,
  onToggleVisibility,
  isLinking,
}: {
  config: PlatformConfig;
  account: PlatformAccount | undefined;
  onLink: (value: string) => void;
  onUnlink: () => void;
  onToggleVisibility: (isPublic: boolean) => void;
  isLinking: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [inputValue, setInputValue] = useState("");

  function handleLink() {
    if (!inputValue.trim()) return;
    onLink(inputValue.trim());
    setInputValue("");
    setExpanded(false);
  }

  function handleUnlink() {
    Alert.alert(
      `Unlink ${config.label}`,
      "This will remove your linked account and stop achievement syncing.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Unlink", style: "destructive", onPress: onUnlink },
      ]
    );
  }

  return (
    <View style={styles.platformCard}>
      <View style={styles.platformHeader}>
        <View style={styles.platformLeft}>
          <Text style={styles.platformIcon}>{config.icon}</Text>
          <View>
            <Text style={styles.platformLabel}>{config.label}</Text>
            {account ? (
              <Text style={styles.platformUsername}>@{account.username}</Text>
            ) : (
              <Text style={styles.platformNotLinked}>Not linked</Text>
            )}
          </View>
        </View>

        {account ? (
          <TouchableOpacity onPress={handleUnlink} style={styles.unlinkBtn}>
            <Text style={styles.unlinkBtnText}>Unlink</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={() => setExpanded((e) => !e)}
            style={styles.linkBtn}
          >
            <Text style={styles.linkBtnText}>
              {expanded ? "Cancel" : "Link"}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Linked account controls */}
      {account && (
        <View style={styles.accountControls}>
          <View style={styles.visibilityRow}>
            <Text style={styles.visibilityLabel}>Show on profile</Text>
            <TouchableOpacity
              onPress={() => onToggleVisibility(!account.isPublic)}
              style={[styles.toggle, account.isPublic && styles.toggleOn]}
            >
              <View
                style={[
                  styles.toggleThumb,
                  account.isPublic && styles.toggleThumbOn,
                ]}
              />
            </TouchableOpacity>
          </View>
          {account.syncedAt && (
            <Text style={styles.syncedText}>
              Last synced:{" "}
              {new Date(account.syncedAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </Text>
          )}
        </View>
      )}

      {/* Link form */}
      {expanded && !account && (
        <View style={styles.linkForm}>
          <Text style={styles.helpText}>{config.helpText}</Text>
          <TextInput
            style={styles.input}
            placeholder={config.placeholder}
            placeholderTextColor="#555"
            value={inputValue}
            onChangeText={setInputValue}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TouchableOpacity
            onPress={handleLink}
            style={[
              styles.linkSubmitBtn,
              (!inputValue.trim() || isLinking) && styles.linkSubmitBtnDisabled,
            ]}
            disabled={!inputValue.trim() || isLinking}
          >
            {isLinking ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.linkSubmitBtnText}>Link Account</Text>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

export default function LinkedAccountsScreen() {
  const qc = useQueryClient();
  const [linkingPlatform, setLinkingPlatform] =
    useState<ExternalPlatform | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["platformAccounts"],
    queryFn: getPlatformAccounts,
  });

  const accounts = data?.accounts ?? [];

  function getAccount(platform: ExternalPlatform) {
    return accounts.find((a) => a.platform === platform);
  }

  const { mutate: doLink } = useMutation({
    mutationFn: async ({
      platform,
      value,
    }: {
      platform: ExternalPlatform;
      value: string;
    }) => {
      setLinkingPlatform(platform);
      if (platform === "STEAM") await linkSteamAccount(value);
      else if (platform === "PSN") await linkPsnAccount(value);
      else await linkXboxAccount(value);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platformAccounts"] });
    },
    onError: (err: Error) => {
      Alert.alert("Link Failed", err.message || "Could not link account.");
    },
    onSettled: () => setLinkingPlatform(null),
  });

  const { mutate: doUnlink } = useMutation({
    mutationFn: (platform: ExternalPlatform) => unlinkPlatformAccount(platform),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["platformAccounts"] }),
  });

  const { mutate: doToggleVisibility } = useMutation({
    mutationFn: ({
      platform,
      isPublic,
    }: {
      platform: ExternalPlatform;
      isPublic: boolean;
    }) => togglePlatformAccountVisibility(platform, isPublic),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["platformAccounts"] }),
  });

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#3b82f6" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
      <Text style={styles.description}>
        Link your gaming platform accounts to sync achievements and track your
        games across platforms.
      </Text>

      {PLATFORMS.map((config) => (
        <PlatformRow
          key={config.id}
          config={config}
          account={getAccount(config.id)}
          onLink={(value) => doLink({ platform: config.id, value })}
          onUnlink={() => doUnlink(config.id)}
          onToggleVisibility={(isPublic) =>
            doToggleVisibility({ platform: config.id, isPublic })
          }
          isLinking={linkingPlatform === config.id}
        />
      ))}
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
  description: {
    color: "#9ca3af",
    fontSize: 13,
    lineHeight: 19,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  platformCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: "#141418",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#1e1e22",
    overflow: "hidden",
  },
  platformHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
  },
  platformLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  platformIcon: { fontSize: 24 },
  platformLabel: { color: "#fff", fontSize: 15, fontWeight: "600" },
  platformUsername: { color: "#3b82f6", fontSize: 13, marginTop: 2 },
  platformNotLinked: { color: "#555", fontSize: 13, marginTop: 2 },
  linkBtn: {
    borderWidth: 1,
    borderColor: "#3b82f6",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  linkBtnText: { color: "#3b82f6", fontSize: 13, fontWeight: "500" },
  unlinkBtn: {
    borderWidth: 1,
    borderColor: "#2a2a2e",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  unlinkBtnText: { color: "#9ca3af", fontSize: 13, fontWeight: "500" },
  accountControls: {
    borderTopWidth: 1,
    borderTopColor: "#1e1e22",
    padding: 12,
    gap: 8,
  },
  visibilityRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  visibilityLabel: { color: "#9ca3af", fontSize: 13 },
  toggle: {
    width: 44,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#2a2a2e",
    justifyContent: "center",
    paddingHorizontal: 2,
  },
  toggleOn: { backgroundColor: "#3b82f6" },
  toggleThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#666",
  },
  toggleThumbOn: {
    backgroundColor: "#fff",
    marginLeft: "auto" as never,
  },
  syncedText: { color: "#555", fontSize: 11 },
  linkForm: {
    borderTopWidth: 1,
    borderTopColor: "#1e1e22",
    padding: 16,
    gap: 10,
  },
  helpText: { color: "#666", fontSize: 12 },
  input: {
    backgroundColor: "#1a1a1e",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#2a2a2e",
    color: "#fff",
    fontSize: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  linkSubmitBtn: {
    backgroundColor: "#3b82f6",
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  linkSubmitBtnDisabled: { backgroundColor: "#1a2e4a" },
  linkSubmitBtnText: { color: "#fff", fontSize: 14, fontWeight: "600" },
});
