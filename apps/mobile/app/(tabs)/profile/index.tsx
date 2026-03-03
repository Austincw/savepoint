import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { router } from "expo-router";
import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import { getMe, getUserLogs, getUserReviews, getUserLists } from "@/api/users";
import { useAuth } from "@/hooks/useAuth";
import { GameCard } from "@/components/game/GameCard";
import { ReviewCard } from "@/components/review/ReviewCard";
import { ListCard } from "@/components/list/ListCard";
import { SafeAreaView } from "react-native-safe-area-context";
import { useState } from "react";
import type { GameLogEntry, ReviewItem, ListItem } from "@/types/api";

type Tab = "games" | "reviews" | "lists";

export default function OwnProfileScreen() {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("games");

  const { data: me, refetch, isRefetching } = useQuery({
    queryKey: ["me"],
    queryFn: getMe,
  });

  // Games tab
  const {
    data: logsPages,
    isLoading: logsLoading,
    fetchNextPage: fetchMoreLogs,
    hasNextPage: hasMoreLogs,
    isFetchingNextPage: fetchingMoreLogs,
  } = useInfiniteQuery({
    queryKey: ["userLogs", user?.username],
    queryFn: ({ pageParam }) => getUserLogs(user!.username!, pageParam as string | null),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor ?? null,
    enabled: !!user?.username,
  });

  // Reviews tab
  const {
    data: reviewsPages,
    isLoading: reviewsLoading,
    fetchNextPage: fetchMoreReviews,
    hasNextPage: hasMoreReviews,
    isFetchingNextPage: fetchingMoreReviews,
  } = useInfiniteQuery({
    queryKey: ["userReviews", user?.username],
    queryFn: ({ pageParam }) => getUserReviews(user!.username!, pageParam as string | null),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor ?? null,
    enabled: !!user?.username,
  });

  // Lists tab
  const { data: listsData, isLoading: listsLoading } = useQuery({
    queryKey: ["userLists", user?.username],
    queryFn: () => getUserLists(user!.username!),
    enabled: !!user?.username,
  });

  const displayName = me?.displayName ?? me?.name ?? user?.displayName ?? user?.username ?? "Me";
  const logs = logsPages?.pages.flatMap((p) => p.items) ?? [];
  const reviews = reviewsPages?.pages.flatMap((p) => p.items) ?? [];
  const lists = listsData?.items ?? [];

  const TABS: { key: Tab; label: string }[] = [
    { key: "games", label: "Games" },
    { key: "reviews", label: "Reviews" },
    { key: "lists", label: "Lists" },
  ];

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor="#3b82f6"
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.displayName}>{displayName}</Text>
            {user?.username && (
              <Text style={styles.username}>@{user.username}</Text>
            )}
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.editBtn}
              onPress={() => router.push("/(tabs)/profile/edit")}
            >
              <Text style={styles.editBtnText}>Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={logout}>
              <Text style={styles.logoutText}>Log out</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Achievements link */}
        <TouchableOpacity
          style={styles.achievementsLink}
          onPress={() =>
            router.push({
              pathname: "/(tabs)/profile/achievements",
              params: { username: user?.username },
            } as never)
          }
        >
          <Text style={styles.achievementsLinkText}>🏆 View Achievements</Text>
          <Text style={styles.achievementsLinkArrow}>›</Text>
        </TouchableOpacity>

        {/* Settings links */}
        <View style={styles.settingsRow}>
          <TouchableOpacity
            style={styles.settingsLink}
            onPress={() => router.push("/(tabs)/profile/linked-accounts")}
          >
            <Text style={styles.settingsLinkText}>Linked Platforms</Text>
          </TouchableOpacity>
          <Text style={styles.settingsDot}>·</Text>
          <TouchableOpacity
            style={styles.settingsLink}
            onPress={() => router.push("/(tabs)/profile/notification-settings")}
          >
            <Text style={styles.settingsLinkText}>Notifications</Text>
          </TouchableOpacity>
        </View>

        {/* Tab bar */}
        <View style={styles.tabBar}>
          {TABS.map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tab, activeTab === tab.key && styles.tabActive]}
              onPress={() => setActiveTab(tab.key)}
            >
              <Text
                style={[
                  styles.tabText,
                  activeTab === tab.key && styles.tabTextActive,
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Games tab */}
        {activeTab === "games" && (
          <View style={styles.tabContent}>
            {logsLoading ? (
              <ActivityIndicator color="#3b82f6" style={{ marginTop: 24 }} />
            ) : logs.length === 0 ? (
              <Text style={styles.emptyText}>No games logged yet.</Text>
            ) : (
              <>
                <View style={styles.gamesGrid}>
                  {logs.map((log: GameLogEntry) => (
                    <View key={log.id} style={styles.gameGridItem}>
                      <GameCard game={log.game} size="sm" />
                    </View>
                  ))}
                </View>
                {hasMoreLogs && (
                  <TouchableOpacity
                    style={styles.loadMoreBtn}
                    onPress={() => fetchMoreLogs()}
                    disabled={fetchingMoreLogs}
                  >
                    {fetchingMoreLogs ? (
                      <ActivityIndicator size="small" color="#3b82f6" />
                    ) : (
                      <Text style={styles.loadMoreText}>Load more</Text>
                    )}
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        )}

        {/* Reviews tab */}
        {activeTab === "reviews" && (
          <View style={styles.tabContent}>
            {reviewsLoading ? (
              <ActivityIndicator color="#3b82f6" style={{ marginTop: 24 }} />
            ) : reviews.length === 0 ? (
              <Text style={styles.emptyText}>No reviews yet.</Text>
            ) : (
              <>
                {reviews.map((review: ReviewItem) => (
                  <ReviewCard
                    key={review.id}
                    review={review}
                    queryKey={["userReviews", user?.username]}
                  />
                ))}
                {hasMoreReviews && (
                  <TouchableOpacity
                    style={styles.loadMoreBtn}
                    onPress={() => fetchMoreReviews()}
                    disabled={fetchingMoreReviews}
                  >
                    {fetchingMoreReviews ? (
                      <ActivityIndicator size="small" color="#3b82f6" />
                    ) : (
                      <Text style={styles.loadMoreText}>Load more</Text>
                    )}
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        )}

        {/* Lists tab */}
        {activeTab === "lists" && (
          <View style={styles.tabContent}>
            {listsLoading ? (
              <ActivityIndicator color="#3b82f6" style={{ marginTop: 24 }} />
            ) : lists.length === 0 ? (
              <Text style={styles.emptyText}>No lists yet.</Text>
            ) : (
              <View style={styles.listsGrid}>
                {lists.map((list: ListItem) => (
                  <ListCard key={list.id} list={list} />
                ))}
              </View>
            )}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f0f10" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#1e1e22",
  },
  displayName: { color: "#fff", fontSize: 22, fontWeight: "700" },
  username: { color: "#666", fontSize: 14, marginTop: 2 },
  headerActions: { alignItems: "flex-end", gap: 8 },
  editBtn: {
    borderWidth: 1,
    borderColor: "#2a2a2e",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  editBtnText: { color: "#9ca3af", fontSize: 13, fontWeight: "500" },
  logoutText: { color: "#ef4444", fontSize: 13 },
  achievementsLink: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#1e1e22",
  },
  achievementsLinkText: { color: "#9ca3af", fontSize: 14 },
  achievementsLinkArrow: { color: "#555", fontSize: 18 },
  settingsRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 6,
  },
  settingsLink: { paddingVertical: 4 },
  settingsLinkText: { color: "#3b82f6", fontSize: 13 },
  settingsDot: { color: "#444", fontSize: 13 },
  tabBar: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#1e1e22",
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabActive: { borderBottomColor: "#3b82f6" },
  tabText: { color: "#666", fontSize: 13, fontWeight: "500" },
  tabTextActive: { color: "#3b82f6" },
  tabContent: { padding: 16 },
  emptyText: { color: "#666", fontSize: 14, textAlign: "center", marginTop: 24 },
  gamesGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  gameGridItem: { flexShrink: 0 },
  listsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  loadMoreBtn: {
    paddingVertical: 14,
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "#1e1e22",
    marginTop: 8,
  },
  loadMoreText: { color: "#3b82f6", fontSize: 14 },
});
