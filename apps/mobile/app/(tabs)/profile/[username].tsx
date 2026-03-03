import {
  View,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Text,
  TouchableOpacity,
  RefreshControl,
} from "react-native";
import { useEffect, useState } from "react";
import { useLocalSearchParams, useNavigation, router } from "expo-router";
import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import {
  getUserProfile,
  getUserLogs,
  getUserReviews,
  getUserLists,
} from "@/api/users";
import { useAuth } from "@/hooks/useAuth";
import { ProfileHeader } from "@/components/profile/ProfileHeader";
import { GameCard } from "@/components/game/GameCard";
import { ReviewCard } from "@/components/review/ReviewCard";
import { ListCard } from "@/components/list/ListCard";
import type { GameLogEntry, ReviewItem, ListItem } from "@/types/api";

type Tab = "games" | "reviews" | "lists";

export default function PublicProfileScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const navigation = useNavigation();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("games");

  const {
    data: profile,
    isLoading: profileLoading,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ["userProfile", username],
    queryFn: () => getUserProfile(username),
    enabled: !!username,
  });

  useEffect(() => {
    if (profile) {
      const name = profile.displayName ?? profile.name ?? profile.username;
      navigation.setOptions({ title: name ?? username });
    }
  }, [profile, navigation, username]);

  // Games tab — paginated
  const {
    data: logsPages,
    isLoading: logsLoading,
    fetchNextPage: fetchMoreLogs,
    hasNextPage: hasMoreLogs,
    isFetchingNextPage: fetchingMoreLogs,
  } = useInfiniteQuery({
    queryKey: ["userLogs", username],
    queryFn: ({ pageParam }) => getUserLogs(username, pageParam as string | null),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor ?? null,
    enabled: !!username,
  });

  // Reviews tab — paginated
  const {
    data: reviewsPages,
    isLoading: reviewsLoading,
    fetchNextPage: fetchMoreReviews,
    hasNextPage: hasMoreReviews,
    isFetchingNextPage: fetchingMoreReviews,
  } = useInfiniteQuery({
    queryKey: ["userReviews", username],
    queryFn: ({ pageParam }) => getUserReviews(username, pageParam as string | null),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor ?? null,
    enabled: !!username,
  });

  // Lists tab
  const { data: listsData, isLoading: listsLoading } = useQuery({
    queryKey: ["userLists", username],
    queryFn: () => getUserLists(username),
    enabled: !!username,
  });

  if (profileLoading || !profile) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#3b82f6" size="large" />
      </View>
    );
  }

  const isOwnProfile = user?.username === username;
  const logs = logsPages?.pages.flatMap((p) => p.items) ?? [];
  const reviews = reviewsPages?.pages.flatMap((p) => p.items) ?? [];
  const lists = listsData?.items ?? [];

  const TABS: { key: Tab; label: string; count?: number }[] = [
    { key: "games", label: "Games", count: profile.stats?.gamesLogged },
    { key: "reviews", label: "Reviews", count: profile.stats?.reviewCount },
    { key: "lists", label: "Lists", count: profile.stats?.listCount },
  ];

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={refetch}
          tintColor="#3b82f6"
        />
      }
    >
      <ProfileHeader profile={profile} isOwnProfile={isOwnProfile} />

      {/* Achievements link */}
      <TouchableOpacity
        style={styles.achievementsLink}
        onPress={() =>
          router.push({
            pathname: "/(tabs)/profile/achievements",
            params: { username },
          } as never)
        }
      >
        <Text style={styles.achievementsLinkText}>🏆 View Achievements</Text>
        <Text style={styles.achievementsLinkArrow}>›</Text>
      </TouchableOpacity>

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
              {tab.count != null ? ` (${tab.count})` : ""}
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
                  queryKey={["userReviews", username]}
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
  tabBar: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#1e1e22",
    marginTop: 16,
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
  gamesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  gameGridItem: { flexShrink: 0 },
  listsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
  },
  loadMoreBtn: {
    paddingVertical: 14,
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "#1e1e22",
    marginTop: 8,
  },
  loadMoreText: { color: "#3b82f6", fontSize: 14 },
});
