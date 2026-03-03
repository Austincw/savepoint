import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { getTrendingGames, getAnticipatedGames } from "@/api/games";
import { GameCard } from "@/components/game/GameCard";

export default function GamesScreen() {
  const {
    data: trending,
    isLoading: trendingLoading,
    refetch: refetchTrending,
  } = useQuery({
    queryKey: ["games", "trending"],
    queryFn: getTrendingGames,
    staleTime: 1000 * 60 * 60, // 1hr
  });

  const { data: anticipated } = useQuery({
    queryKey: ["games", "anticipated"],
    queryFn: getAnticipatedGames,
    staleTime: 1000 * 60 * 60,
  });

  if (trendingLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#3b82f6" size="large" />
      </View>
    );
  }

  return (
    <FlatList
      style={styles.container}
      data={[]}
      renderItem={null}
      keyExtractor={() => ""}
      ListHeaderComponent={
        <View>
          {/* Trending */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Trending</Text>
            <FlatList
              data={trending?.items ?? []}
              renderItem={({ item }) => (
                <View style={{ marginRight: 10 }}>
                  <GameCard game={item} size="md" />
                </View>
              )}
              keyExtractor={(g) => g.id}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingLeft: 16, paddingRight: 6 }}
            />
          </View>

          {/* Anticipated */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Coming Soon</Text>
            <FlatList
              data={anticipated?.items ?? []}
              renderItem={({ item }) => (
                <View style={{ marginRight: 10 }}>
                  <GameCard game={item} size="md" />
                </View>
              )}
              keyExtractor={(g) => g.id}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingLeft: 16, paddingRight: 6 }}
            />
          </View>
        </View>
      }
      refreshControl={
        <RefreshControl
          refreshing={trendingLoading}
          onRefresh={refetchTrending}
          tintColor="#3b82f6"
        />
      }
    />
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
  section: {
    marginTop: 24,
  },
  sectionTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 14,
    paddingHorizontal: 16,
  },
});
