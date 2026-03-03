import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
} from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import type { GameSummary } from "@/types/api";
import { StarRatingDisplay } from "../rating/StarRatingDisplay";

interface Props {
  game: GameSummary;
  size?: "sm" | "md" | "lg";
}

const CARD_WIDTH = (Dimensions.get("window").width - 48) / 3;

export function GameCard({ game, size = "md" }: Props) {
  const cardWidth = size === "sm" ? 80 : size === "lg" ? 160 : CARD_WIDTH;
  const cardHeight = cardWidth * 1.4;

  return (
    <TouchableOpacity
      style={[styles.card, { width: cardWidth }]}
      onPress={() => router.push(`/(tabs)/games/${game.slug}`)}
      activeOpacity={0.8}
    >
      <Image
        source={{ uri: game.coverUrl ?? undefined }}
        style={[styles.cover, { width: cardWidth, height: cardHeight }]}
        contentFit="cover"
        
      />
      {size !== "sm" && (
        <View style={styles.meta}>
          <Text style={styles.title} numberOfLines={1}>
            {game.title}
          </Text>
          {game.avgRating != null && (
            <StarRatingDisplay value={game.avgRating} size={11} />
          )}
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 8,
  },
  cover: {
    borderRadius: 6,
    backgroundColor: "#1a1a1e",
  },
  meta: {
    marginTop: 5,
    gap: 2,
  },
  title: {
    color: "#d1d5db",
    fontSize: 11,
    lineHeight: 14,
  },
});
