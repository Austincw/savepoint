import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from "react-native";
import { Image } from "expo-image";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toggleReviewLike } from "@/api/reviews";
import { StarRatingDisplay } from "@/components/rating/StarRatingDisplay";
import { useAuth } from "@/hooks/useAuth";
import type { ReviewItem } from "@/types/api";

interface Props {
  review: ReviewItem;
  queryKey: unknown[];
}

export function ReviewCard({ review, queryKey }: Props) {
  const { isAuthenticated } = useAuth();
  const qc = useQueryClient();
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);

  const { mutate: like } = useMutation({
    mutationFn: () => toggleReviewLike(review.id),
    onSuccess: ({ liked, count }) => {
      qc.setQueryData(queryKey, (old: { pages: Array<{ items: ReviewItem[] }> } | undefined) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            items: page.items.map((r) =>
              r.id === review.id
                ? { ...r, likedByViewer: liked, _count: { ...r._count, likes: count } }
                : r
            ),
          })),
        };
      });
    },
  });

  const displayName =
    review.user.displayName ?? review.user.username ?? "Unknown";
  const dateStr = new Date(review.publishedAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const isSpoilerHidden = review.hasSpoilers && !spoilerRevealed;

  return (
    <View style={styles.card}>
      {/* Author row */}
      <View style={styles.authorRow}>
        <Image
          source={{ uri: review.user.image ?? undefined }}
          style={styles.avatar}
          contentFit="cover"
        />
        <View style={styles.authorMeta}>
          <Text style={styles.authorName}>{displayName}</Text>
          <Text style={styles.date}>{dateStr}</Text>
        </View>
        {review.rating != null && (
          <StarRatingDisplay value={review.rating} size={12} />
        )}
      </View>

      {/* Review body */}
      {isSpoilerHidden ? (
        <TouchableOpacity
          onPress={() => setSpoilerRevealed(true)}
          style={styles.spoilerBox}
        >
          <Text style={styles.spoilerLabel}>⚠ Contains spoilers</Text>
          <Text style={styles.spoilerTap}>Tap to reveal</Text>
        </TouchableOpacity>
      ) : (
        <Text style={styles.body}>{review.body}</Text>
      )}

      {/* Footer */}
      <View style={styles.footer}>
        {isAuthenticated && (
          <TouchableOpacity
            style={styles.likeBtn}
            onPress={() => like()}
          >
            <Text
              style={[styles.likeIcon, review.likedByViewer && styles.likeIconActive]}
            >
              ♥
            </Text>
            <Text style={styles.likeCount}>{review._count.likes}</Text>
          </TouchableOpacity>
        )}
        {!isAuthenticated && review._count.likes > 0 && (
          <Text style={styles.likeCount}>♥ {review._count.likes}</Text>
        )}
        {review.hasSpoilers && (
          <View style={styles.spoilerBadge}>
            <Text style={styles.spoilerBadgeText}>Spoilers</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#141418",
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#1e1e22",
    gap: 10,
  },
  authorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#2a2a2e",
  },
  authorMeta: { flex: 1 },
  authorName: { color: "#fff", fontSize: 13, fontWeight: "600" },
  date: { color: "#555", fontSize: 11, marginTop: 1 },
  body: { color: "#d1d5db", fontSize: 14, lineHeight: 21 },
  spoilerBox: {
    backgroundColor: "#1a1a1e",
    borderRadius: 8,
    padding: 12,
    alignItems: "center",
    gap: 4,
  },
  spoilerLabel: { color: "#9ca3af", fontSize: 13, fontWeight: "500" },
  spoilerTap: { color: "#555", fontSize: 12 },
  footer: { flexDirection: "row", alignItems: "center", gap: 10 },
  likeBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  likeIcon: { color: "#555", fontSize: 16 },
  likeIconActive: { color: "#ef4444" },
  likeCount: { color: "#666", fontSize: 13 },
  spoilerBadge: {
    backgroundColor: "#2a2a2e",
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginLeft: "auto",
  },
  spoilerBadgeText: { color: "#666", fontSize: 11 },
});
