import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { useEffect, useState } from "react";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { getGame, getGameReviews } from "@/api/games";
import { getMyLogForGame } from "@/api/logs";
import { StarRatingDisplay } from "@/components/rating/StarRatingDisplay";
import { LogBottomSheet } from "@/components/log/LogBottomSheet";
import { ReviewCard } from "@/components/review/ReviewCard";
import { WriteReviewModal } from "@/components/review/WriteReviewModal";
import { useAuth } from "@/hooks/useAuth";

export default function GameDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const navigation = useNavigation();
  const { isAuthenticated } = useAuth();
  const [showLog, setShowLog] = useState(false);
  const [showReview, setShowReview] = useState(false);

  const { data: game, isLoading } = useQuery({
    queryKey: ["game", slug],
    queryFn: () => getGame(slug),
    enabled: !!slug,
  });

  useEffect(() => {
    if (game) navigation.setOptions({ title: game.title });
  }, [game, navigation]);

  const { data: myLog } = useQuery({
    queryKey: ["myLog", slug],
    queryFn: () => getMyLogForGame(slug),
    enabled: !!slug && isAuthenticated,
  });

  const reviewQueryKey = ["gameReviews", slug];

  const {
    data: reviewPages,
    isLoading: reviewsLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: reviewQueryKey,
    queryFn: ({ pageParam }) => getGameReviews(slug, pageParam as string | null),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor ?? null,
    enabled: !!slug,
  });

  const reviews = reviewPages?.pages.flatMap((p) => p.items) ?? [];

  if (isLoading || !game) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#3b82f6" size="large" />
      </View>
    );
  }

  const year = game.releaseDate
    ? new Date(game.releaseDate).getFullYear()
    : null;

  return (
    <>
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
        {/* Hero */}
        <View style={styles.hero}>
          <Image
            source={{ uri: game.coverUrl ?? undefined }}
            style={styles.cover}
            contentFit="cover"
          />
          <View style={styles.heroMeta}>
            <Text style={styles.title}>{game.title}</Text>
            {year && <Text style={styles.year}>{year}</Text>}
            {game.developer && (
              <Text style={styles.developer}>{game.developer}</Text>
            )}
            {game.avgRating != null && (
              <View style={styles.ratingRow}>
                <StarRatingDisplay value={game.avgRating} size={14} />
                <Text style={styles.ratingText}>
                  {game.avgRating.toFixed(1)} ({game.ratingCount})
                </Text>
              </View>
            )}
            {(game.genres?.length ?? 0) > 0 && (
              <View style={styles.chips}>
                {game.genres.slice(0, 4).map((g) => (
                  <View key={g.id} style={styles.chip}>
                    <Text style={styles.chipText}>{g.name}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>

        {/* Log button */}
        {isAuthenticated && (
          <TouchableOpacity
            style={[styles.logButton, myLog && styles.logButtonLogged]}
            onPress={() => setShowLog(true)}
          >
            <Text style={styles.logButtonText}>
              {myLog
                ? `✓ ${myLog.status.replace(/_/g, " ")}`
                : "+ Log this game"}
            </Text>
          </TouchableOpacity>
        )}

        {/* Description */}
        {game.description && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>About</Text>
            <Text style={styles.description}>{game.description}</Text>
          </View>
        )}

        {/* Platforms */}
        {(game.platforms?.length ?? 0) > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Platforms</Text>
            <View style={styles.chips}>
              {game.platforms.map((p) => (
                <View key={p.id} style={styles.chip}>
                  <Text style={styles.chipText}>{p.name}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Reviews section */}
        <View style={styles.section}>
          <View style={styles.reviewsHeader}>
            <Text style={styles.sectionTitle}>Reviews</Text>
            {isAuthenticated && (
              <TouchableOpacity onPress={() => setShowReview(true)}>
                <Text style={styles.writeReviewBtn}>Write a review</Text>
              </TouchableOpacity>
            )}
          </View>

          {reviewsLoading ? (
            <ActivityIndicator color="#3b82f6" style={{ marginTop: 12 }} />
          ) : reviews.length === 0 ? (
            <View style={styles.emptyReviews}>
              <Text style={styles.emptyReviewsText}>
                No reviews yet. Be the first!
              </Text>
            </View>
          ) : (
            <>
              {reviews.map((r) => (
                <ReviewCard key={r.id} review={r} queryKey={reviewQueryKey} />
              ))}
              {hasNextPage && (
                <TouchableOpacity
                  style={styles.loadMoreBtn}
                  onPress={() => fetchNextPage()}
                  disabled={isFetchingNextPage}
                >
                  {isFetchingNextPage ? (
                    <ActivityIndicator size="small" color="#3b82f6" />
                  ) : (
                    <Text style={styles.loadMoreText}>Load more reviews</Text>
                  )}
                </TouchableOpacity>
              )}
            </>
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {showLog && (
        <LogBottomSheet
          visible={showLog}
          onClose={() => setShowLog(false)}
          gameSlug={slug}
          gameTitle={game.title}
          existingLog={myLog}
        />
      )}

      {showReview && (
        <WriteReviewModal
          visible={showReview}
          onClose={() => setShowReview(false)}
          gameSlug={slug}
          gameTitle={game.title}
        />
      )}
    </>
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
  hero: { flexDirection: "row", padding: 16, gap: 16 },
  cover: {
    width: 120,
    height: 168,
    borderRadius: 8,
    backgroundColor: "#1a1a1e",
    flexShrink: 0,
  },
  heroMeta: { flex: 1, gap: 4 },
  title: { color: "#fff", fontSize: 20, fontWeight: "700", lineHeight: 26 },
  year: { color: "#9ca3af", fontSize: 13 },
  developer: { color: "#9ca3af", fontSize: 13 },
  ratingRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  ratingText: { color: "#9ca3af", fontSize: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  chip: {
    backgroundColor: "#1e1e22",
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  chipText: { color: "#9ca3af", fontSize: 11 },
  logButton: {
    marginHorizontal: 16,
    backgroundColor: "#1e1e22",
    borderWidth: 1,
    borderColor: "#3b82f6",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginBottom: 4,
  },
  logButtonLogged: { backgroundColor: "#1a2e4a" },
  logButtonText: { color: "#3b82f6", fontSize: 15, fontWeight: "600" },
  section: { paddingHorizontal: 16, marginTop: 20 },
  sectionTitle: { color: "#fff", fontSize: 16, fontWeight: "600", marginBottom: 8 },
  description: { color: "#9ca3af", fontSize: 14, lineHeight: 22 },
  reviewsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  writeReviewBtn: { color: "#3b82f6", fontSize: 13, fontWeight: "500" },
  emptyReviews: { paddingVertical: 20, alignItems: "center" },
  emptyReviewsText: { color: "#555", fontSize: 14 },
  loadMoreBtn: {
    paddingVertical: 14,
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "#1e1e22",
    marginTop: 4,
  },
  loadMoreText: { color: "#3b82f6", fontSize: 14 },
});
