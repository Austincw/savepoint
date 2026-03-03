import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { getNotifications, markAllNotificationsRead } from "@/api/notifications";
import type { NotificationItem } from "@/types/api";

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export default function NotificationsScreen() {
  const queryClient = useQueryClient();

  const {
    data,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
    hasNextPage,
    refetch,
    isRefetching,
  } = useInfiniteQuery({
    queryKey: ["notifications"],
    queryFn: ({ pageParam }) => getNotifications(pageParam ?? null),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? null,
  });

  const { mutate: markRead } = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const items = data?.pages.flatMap((p) => p.items) ?? [];
  const unreadCount = data?.pages[0]?.unreadCount ?? 0;

  function renderItem({ item }: { item: NotificationItem }) {
    return (
      <View
        style={[
          styles.item,
          !item.isRead && styles.itemUnread,
        ]}
      >
        <Image
          source={{ uri: item.actorAvatar ?? undefined }}
          style={styles.avatar}
          contentFit="cover"
          
        />
        <View style={styles.itemBody}>
          <Text style={styles.itemActor}>{item.actorName}</Text>
          <Text style={styles.itemMessage}>{item.message}</Text>
        </View>
        <Text style={styles.timestamp}>{timeAgo(item.createdAt)}</Text>
      </View>
    );
  }

  if (isLoading) {
    return (
      <SafeAreaView style={styles.loading} edges={["top"]}>
        <ActivityIndicator color="#3b82f6" size="large" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      {unreadCount > 0 && (
        <TouchableOpacity style={styles.markAllBtn} onPress={() => markRead()}>
          <Text style={styles.markAllText}>Mark all as read ({unreadCount})</Text>
        </TouchableOpacity>
      )}
      <FlatList
        data={items}
        renderItem={renderItem}
        keyExtractor={(n) => n.id}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No notifications yet</Text>
          </View>
        }
        ListFooterComponent={
          isFetchingNextPage ? (
            <ActivityIndicator color="#3b82f6" style={{ marginVertical: 16 }} />
          ) : null
        }
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor="#3b82f6"
          />
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0f0f10",
  },
  loading: {
    flex: 1,
    backgroundColor: "#0f0f10",
    justifyContent: "center",
    alignItems: "center",
  },
  markAllBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#1a1a1e",
  },
  markAllText: {
    color: "#3b82f6",
    fontSize: 13,
    fontWeight: "500",
  },
  item: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#1a1a1e",
    alignItems: "flex-start",
    gap: 12,
  },
  itemUnread: {
    backgroundColor: "#0d1e2e",
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#1a1a1e",
  },
  itemBody: {
    flex: 1,
    gap: 2,
  },
  itemActor: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "600",
  },
  itemMessage: {
    color: "#9ca3af",
    fontSize: 13,
    lineHeight: 18,
  },
  timestamp: {
    color: "#666",
    fontSize: 11,
    marginTop: 2,
  },
  empty: {
    padding: 40,
    alignItems: "center",
  },
  emptyText: {
    color: "#666",
    fontSize: 14,
  },
});
