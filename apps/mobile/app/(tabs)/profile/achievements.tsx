import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { getUserAchievements } from "@/api/users";
import type { AchievementItem, ExternalPlatform } from "@/types/api";

const PLATFORMS: { key: ExternalPlatform | null; label: string }[] = [
  { key: null, label: "All" },
  { key: "STEAM", label: "Steam" },
  { key: "PSN", label: "PlayStation" },
  { key: "XBOX", label: "Xbox" },
];

export default function AchievementsScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const [platform, setPlatform] = useState<ExternalPlatform | null>(null);

  const {
    data,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["userAchievements", username, platform],
    queryFn: ({ pageParam }) =>
      getUserAchievements(username, platform, pageParam as string | null),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor ?? null,
    enabled: !!username,
  });

  const achievements = data?.pages.flatMap((p) => p.items) ?? [];

  function renderItem({ item }: { item: AchievementItem }) {
    const a = item.achievement;
    const dateStr = new Date(item.earnedAt).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

    return (
      <View style={styles.item}>
        <Image
          source={{ uri: a.iconUrl ?? undefined }}
          style={[styles.icon, a.isRare && styles.iconRare]}
          contentFit="contain"
        />
        <View style={styles.itemMeta}>
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={1}>
              {a.title}
            </Text>
            {a.isRare && (
              <View style={styles.rareBadge}>
                <Text style={styles.rareBadgeText}>Rare</Text>
              </View>
            )}
          </View>
          {a.description && (
            <Text style={styles.description} numberOfLines={2}>
              {a.description}
            </Text>
          )}
          <View style={styles.itemFooter}>
            <Text style={styles.gameName} numberOfLines={1}>
              {a.game.title}
            </Text>
            <Text style={styles.dot}>·</Text>
            <Text style={styles.date}>{dateStr}</Text>
            {a.points != null && (
              <>
                <Text style={styles.dot}>·</Text>
                <Text style={styles.points}>{a.points}G</Text>
              </>
            )}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Platform filter */}
      <View style={styles.filterRow}>
        {PLATFORMS.map((p) => (
          <TouchableOpacity
            key={p.key ?? "all"}
            style={[
              styles.filterTab,
              platform === p.key && styles.filterTabActive,
            ]}
            onPress={() => setPlatform(p.key)}
          >
            <Text
              style={[
                styles.filterText,
                platform === p.key && styles.filterTextActive,
              ]}
            >
              {p.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {isLoading ? (
        <View style={styles.loading}>
          <ActivityIndicator color="#3b82f6" />
        </View>
      ) : achievements.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No achievements yet</Text>
          <Text style={styles.emptyText}>
            Link a gaming platform account to sync achievements.
          </Text>
        </View>
      ) : (
        <FlatList<AchievementItem>
          data={achievements}
          renderItem={renderItem}
          keyExtractor={(a) => a.id}
          contentContainerStyle={{ paddingBottom: 40 }}
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage) fetchNextPage();
          }}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            isFetchingNextPage ? (
              <ActivityIndicator
                color="#3b82f6"
                style={{ marginVertical: 20 }}
              />
            ) : null
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f0f10" },
  loading: { flex: 1, justifyContent: "center", alignItems: "center" },
  filterRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#1e1e22",
  },
  filterTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#1a1a1e",
  },
  filterTabActive: { backgroundColor: "#1a2e4a" },
  filterText: { color: "#666", fontSize: 13, fontWeight: "500" },
  filterTextActive: { color: "#3b82f6" },
  item: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#1a1a1e",
    gap: 12,
    alignItems: "flex-start",
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: "#1a1a1e",
    flexShrink: 0,
  },
  iconRare: { borderWidth: 1.5, borderColor: "#f59e0b" },
  itemMeta: { flex: 1, gap: 3 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { color: "#fff", fontSize: 14, fontWeight: "600", flex: 1 },
  rareBadge: {
    backgroundColor: "#2a2310",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  rareBadgeText: { color: "#f59e0b", fontSize: 10, fontWeight: "600" },
  description: { color: "#9ca3af", fontSize: 12, lineHeight: 17 },
  itemFooter: { flexDirection: "row", alignItems: "center", gap: 4 },
  gameName: { color: "#555", fontSize: 11, flex: 1 },
  dot: { color: "#333", fontSize: 11 },
  date: { color: "#555", fontSize: 11 },
  points: { color: "#22c55e", fontSize: 11, fontWeight: "500" },
  empty: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 40,
    gap: 8,
  },
  emptyTitle: { color: "#fff", fontSize: 17, fontWeight: "600" },
  emptyText: { color: "#666", fontSize: 14, textAlign: "center", lineHeight: 20 },
});
