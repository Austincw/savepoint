import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
} from "react-native";
import { useEffect } from "react";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { getList, toggleListLike } from "@/api/lists";
import type { ListItem } from "@/types/api";

type Entry = ListItem["entries"][number];

export default function ListDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const qc = useQueryClient();

  const { data: list, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ["list", id],
    queryFn: () => getList(id),
    enabled: !!id,
  });

  useEffect(() => {
    if (list) navigation.setOptions({ title: list.title });
  }, [list, navigation]);

  const { mutate: like } = useMutation({
    mutationFn: () => toggleListLike(id),
    onSuccess: ({ liked, count }) => {
      qc.setQueryData(["list", id], (old: ListItem | undefined) =>
        old
          ? {
              ...old,
              likedByViewer: liked,
              _count: { ...old._count, likes: count },
            }
          : old
      );
    },
  });

  if (isLoading || !list) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#3b82f6" size="large" />
      </View>
    );
  }

  return (
    <FlatList<Entry>
      style={styles.container}
      data={list.entries}
      keyExtractor={(e) => e.game.id}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={refetch}
          tintColor="#3b82f6"
        />
      }
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.title}>{list.title}</Text>
          {list.description ? (
            <Text style={styles.description}>{list.description}</Text>
          ) : null}
          <View style={styles.metaRow}>
            <Text style={styles.metaText}>
              by{" "}
              <Text style={styles.metaName}>
                {list.user.displayName ?? list.user.username ?? "Unknown"}
              </Text>
            </Text>
            <Text style={styles.metaText}>·</Text>
            <Text style={styles.metaText}>{list.entries.length} games</Text>
            <TouchableOpacity onPress={() => like()} style={styles.likeBtn}>
              <Text
                style={[
                  styles.likeIcon,
                  list.likedByViewer && styles.likeIconActive,
                ]}
              >
                ♥
              </Text>
              <Text style={styles.likeCount}>{list._count.likes}</Text>
            </TouchableOpacity>
          </View>
        </View>
      }
      renderItem={({ item, index }) => (
        <View style={styles.entry}>
          {list.isRanked && (
            <Text style={styles.rank}>{index + 1}</Text>
          )}
          <Image
            source={{ uri: item.game.coverUrl ?? undefined }}
            style={styles.cover}
            contentFit="cover"
          />
          <View style={styles.entryMeta}>
            <Text style={styles.gameTitle}>{item.game.title}</Text>
            {item.game.releaseDate ? (
              <Text style={styles.gameYear}>
                {new Date(item.game.releaseDate).getFullYear()}
              </Text>
            ) : null}
          </View>
        </View>
      )}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No games in this list yet.</Text>
        </View>
      }
      contentContainerStyle={{ paddingBottom: 40 }}
    />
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
  header: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#1e1e22",
    gap: 8,
  },
  title: { color: "#fff", fontSize: 22, fontWeight: "700" },
  description: { color: "#9ca3af", fontSize: 14, lineHeight: 20 },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  metaText: { color: "#666", fontSize: 13 },
  metaName: { color: "#9ca3af", fontWeight: "500" },
  likeBtn: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: 4 },
  likeIcon: { color: "#555", fontSize: 16 },
  likeIconActive: { color: "#ef4444" },
  likeCount: { color: "#666", fontSize: 13 },
  entry: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#1a1a1e",
    alignItems: "center",
    gap: 12,
  },
  rank: {
    color: "#666",
    fontSize: 15,
    fontWeight: "600",
    width: 24,
    textAlign: "center",
  },
  cover: {
    width: 44,
    height: 62,
    borderRadius: 4,
    backgroundColor: "#1a1a1e",
  },
  entryMeta: { flex: 1, gap: 4 },
  gameTitle: { color: "#fff", fontSize: 15, fontWeight: "500" },
  gameYear: { color: "#666", fontSize: 13 },
  empty: { padding: 40, alignItems: "center" },
  emptyText: { color: "#666", fontSize: 14 },
});
