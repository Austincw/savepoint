import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import type { ActivityItem as ActivityItemType } from "@/types/api";
import { StarRatingDisplay } from "../rating/StarRatingDisplay";

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

function statusText(status?: string): string {
  if (!status) return "logged";
  const map: Record<string, string> = {
    PLAYING: "is now playing",
    BEATEN: "beat",
    COMPLETED: "completed",
    DROPPED: "dropped",
    WANT_TO_PLAY: "wants to play",
    BACKLOG: "added to backlog",
    SHELVED: "shelved",
  };
  return map[status] ?? "logged";
}

interface Props {
  item: ActivityItemType;
}

export function ActivityItem({ item }: Props) {
  const actor = item.actor;
  const actorName =
    actor.displayName ?? actor.username ?? actor.name ?? "Unknown";
  const avatarUri = actor.avatarUrl ?? actor.image;

  function handleActorPress() {
    if (actor.username) {
      router.push(`/(tabs)/profile/${actor.username}`);
    }
  }

  function handleGamePress() {
    if (item.game?.slug) {
      router.push(`/(tabs)/games/${item.game.slug}`);
    }
  }

  function renderContent() {
    switch (item.type) {
      case "LOG_GAME":
      case "UPDATE_STATUS":
        return (
          <View style={styles.row}>
            <TouchableOpacity onPress={handleActorPress}>
              <Text style={styles.actorName}>{actorName}</Text>
            </TouchableOpacity>
            <Text style={styles.verb}>
              {" "}
              {statusText(item.metadata?.status)}{" "}
            </Text>
            {item.game && (
              <TouchableOpacity onPress={handleGamePress}>
                <Text style={styles.gameTitle}>{item.game.title}</Text>
              </TouchableOpacity>
            )}
            {item.metadata?.rating != null && (
              <View style={{ marginTop: 4 }}>
                <StarRatingDisplay value={item.metadata.rating} size={12} />
              </View>
            )}
          </View>
        );

      case "POST_REVIEW":
        return (
          <View>
            <View style={styles.row}>
              <TouchableOpacity onPress={handleActorPress}>
                <Text style={styles.actorName}>{actorName}</Text>
              </TouchableOpacity>
              <Text style={styles.verb}> reviewed </Text>
              {item.game && (
                <TouchableOpacity onPress={handleGamePress}>
                  <Text style={styles.gameTitle}>{item.game.title}</Text>
                </TouchableOpacity>
              )}
            </View>
            {item.review?.body && (
              <Text style={styles.reviewBody} numberOfLines={3}>
                {item.review.body}
              </Text>
            )}
          </View>
        );

      case "FOLLOW_USER":
        return (
          <View style={styles.row}>
            <TouchableOpacity onPress={handleActorPress}>
              <Text style={styles.actorName}>{actorName}</Text>
            </TouchableOpacity>
            <Text style={styles.verb}> followed </Text>
            {item.targetUser && (
              <TouchableOpacity
                onPress={() =>
                  item.targetUser?.username &&
                  router.push(`/(tabs)/profile/${item.targetUser.username}`)
                }
              >
                <Text style={styles.actorName}>
                  {item.targetUser.displayName ??
                    item.targetUser.username ??
                    "someone"}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        );

      case "CREATE_LIST":
        return (
          <View style={styles.row}>
            <TouchableOpacity onPress={handleActorPress}>
              <Text style={styles.actorName}>{actorName}</Text>
            </TouchableOpacity>
            <Text style={styles.verb}> created a list </Text>
            {item.list && (
              <TouchableOpacity
                onPress={() => router.push(`/lists/${item.list!.id}`)}
              >
                <Text style={styles.gameTitle}>{item.list.title}</Text>
              </TouchableOpacity>
            )}
          </View>
        );

      default:
        return null;
    }
  }

  const content = renderContent();
  if (!content) return null;

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={handleActorPress}>
        <Image
          source={{ uri: avatarUri ?? undefined }}
          style={styles.avatar}
          contentFit="cover"
          
        />
      </TouchableOpacity>
      <View style={styles.body}>
        {content}
        <Text style={styles.timestamp}>{timeAgo(item.createdAt)}</Text>
      </View>
      {item.game?.coverUrl && (
        <TouchableOpacity onPress={handleGamePress}>
          <Image
            source={{ uri: item.game.coverUrl }}
            style={styles.gameCover}
            contentFit="cover"
            
          />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#1a1a1e",
    gap: 10,
    alignItems: "flex-start",
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#1a1a1e",
  },
  body: {
    flex: 1,
    gap: 4,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
  },
  actorName: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 14,
  },
  verb: {
    color: "#9ca3af",
    fontSize: 14,
  },
  gameTitle: {
    color: "#3b82f6",
    fontSize: 14,
    fontWeight: "500",
  },
  reviewBody: {
    color: "#9ca3af",
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
    fontStyle: "italic",
  },
  timestamp: {
    color: "#666",
    fontSize: 11,
    marginTop: 2,
  },
  gameCover: {
    width: 44,
    height: 62,
    borderRadius: 4,
    backgroundColor: "#1a1a1e",
  },
});
