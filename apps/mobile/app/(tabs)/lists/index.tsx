import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { getLists } from "@/api/lists";
import { ListCard } from "@/components/list/ListCard";
import { CreateListModal } from "@/components/list/CreateListModal";
import { useAuth } from "@/hooks/useAuth";
import type { ListItem } from "@/types/api";

type SortOption = "recent" | "popular";

export default function ListsScreen() {
  const { isAuthenticated } = useAuth();
  const [sort, setSort] = useState<SortOption>("recent");
  const [showCreate, setShowCreate] = useState(false);

  // Public lists (paginated)
  const {
    data,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
    hasNextPage,
    refetch,
    isRefetching,
  } = useInfiniteQuery({
    queryKey: ["lists", sort],
    queryFn: ({ pageParam }) =>
      getLists({ cursor: pageParam ?? null }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? null,
  });

  // My lists (non-paginated, shown at top when logged in)
  const { data: myListsData } = useQuery({
    queryKey: ["myLists"],
    queryFn: () => getLists({ mine: true }),
    enabled: isAuthenticated,
  });

  const publicLists = data?.pages.flatMap((p) => p.items) ?? [];
  const myLists = myListsData?.items ?? [];

  function renderItem({ item }: { item: ListItem }) {
    return <ListCard list={item} />;
  }

  const ListHeader = (
    <View>
      {/* Page header */}
      <View style={styles.pageHeader}>
        <View>
          <Text style={styles.pageTitle}>Game Lists</Text>
          <Text style={styles.pageSubtitle}>Curated collections from the community</Text>
        </View>
        {isAuthenticated && (
          <TouchableOpacity
            style={styles.newBtn}
            onPress={() => setShowCreate(true)}
          >
            <Text style={styles.newBtnText}>+ New</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* My Lists section */}
      {isAuthenticated && myLists.length > 0 && (
        <View style={styles.myListsSection}>
          <Text style={styles.sectionTitle}>My Lists</Text>
          <FlatList
            data={myLists}
            renderItem={({ item }) => (
              <View style={{ marginRight: 12 }}>
                <ListCard list={item} />
              </View>
            )}
            keyExtractor={(l) => l.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 4 }}
          />
        </View>
      )}

      {/* Sort tabs */}
      <View style={styles.sortRow}>
        {(["recent", "popular"] as SortOption[]).map((s) => (
          <TouchableOpacity
            key={s}
            style={[styles.sortTab, sort === s && styles.sortTabActive]}
            onPress={() => setSort(s)}
          >
            <Text
              style={[styles.sortTabText, sort === s && styles.sortTabTextActive]}
            >
              {s === "popular" ? "Most Liked" : "Recently Created"}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.loading} edges={["top"]}>
        <ActivityIndicator color="#3b82f6" size="large" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <FlatList<ListItem>
        data={publicLists}
        renderItem={renderItem}
        keyExtractor={(l) => l.id}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No lists yet</Text>
            <Text style={styles.emptyText}>Be the first to create one!</Text>
          </View>
        }
        ListFooterComponent={
          isFetchingNextPage ? (
            <ActivityIndicator color="#3b82f6" style={{ marginVertical: 20 }} />
          ) : null
        }
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor="#3b82f6"
          />
        }
      />

      <CreateListModal
        visible={showCreate}
        onClose={() => setShowCreate(false)}
      />
    </SafeAreaView>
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
  pageHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
  },
  pageTitle: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "700",
  },
  pageSubtitle: {
    color: "#666",
    fontSize: 13,
    marginTop: 2,
  },
  newBtn: {
    backgroundColor: "#3b82f6",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 4,
  },
  newBtnText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "600",
  },
  myListsSection: {
    marginBottom: 8,
  },
  sectionTitle: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  sortRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#1e1e22",
    marginBottom: 16,
  },
  sortTab: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: "#1a1a1e",
  },
  sortTabActive: {
    backgroundColor: "#1a2e4a",
  },
  sortTabText: {
    color: "#666",
    fontSize: 13,
    fontWeight: "500",
  },
  sortTabTextActive: {
    color: "#3b82f6",
  },
  row: {
    paddingHorizontal: 16,
    gap: 16,
  },
  listContent: {
    paddingBottom: 32,
  },
  empty: {
    paddingTop: 60,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "600",
  },
  emptyText: {
    color: "#666",
    fontSize: 14,
  },
});
