import React from "react";
import { View, Text, StyleSheet, TouchableOpacity, Dimensions } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import type { ListItem } from "@/types/api";

interface Props {
  list: ListItem;
}

const CARD_WIDTH = (Dimensions.get("window").width - 48) / 2;

export function ListCard({ list }: Props) {
  const coverEntries = list.entries.slice(0, 4);
  const owner = list.user.displayName ?? list.user.username ?? "Unknown";

  return (
    <TouchableOpacity
      style={[styles.card, { width: CARD_WIDTH }]}
      onPress={() => router.push(`/(tabs)/lists/${list.id}` as never)}
      activeOpacity={0.8}
    >
      {/* 2×2 cover mosaic */}
      <View style={styles.mosaic}>
        {[0, 1, 2, 3].map((i) => {
          const entry = coverEntries[i];
          return (
            <View key={i} style={styles.mosaicCell}>
              {entry?.game.coverUrl ? (
                <Image
                  source={{ uri: entry.game.coverUrl }}
                  style={styles.mosaicImg}
                  contentFit="cover"
                />
              ) : (
                <View style={styles.mosaicPlaceholder} />
              )}
            </View>
          );
        })}
      </View>

      {/* Meta */}
      <View style={styles.meta}>
        <Text style={styles.title} numberOfLines={1}>
          {list.title}
        </Text>
        <View style={styles.metaRow}>
          <Text style={styles.owner} numberOfLines={1}>
            {owner}
          </Text>
          <Text style={styles.dot}>·</Text>
          <Text style={styles.count}>{list._count.entries} games</Text>
        </View>
        {list._count.likes > 0 && (
          <Text style={styles.likes}>♥ {list._count.likes}</Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 16,
  },
  mosaic: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderRadius: 8,
    overflow: "hidden",
    aspectRatio: 1,
    backgroundColor: "#1a1a1e",
  },
  mosaicCell: {
    width: "50%",
    height: "50%",
  },
  mosaicImg: {
    width: "100%",
    height: "100%",
  },
  mosaicPlaceholder: {
    flex: 1,
    backgroundColor: "#222226",
  },
  meta: {
    marginTop: 8,
    gap: 3,
  },
  title: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 17,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  owner: {
    color: "#666",
    fontSize: 11,
    flexShrink: 1,
  },
  dot: {
    color: "#444",
    fontSize: 11,
  },
  count: {
    color: "#666",
    fontSize: 11,
  },
  likes: {
    color: "#666",
    fontSize: 11,
  },
});
