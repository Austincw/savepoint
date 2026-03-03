import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { Image } from "expo-image";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toggleFollow } from "@/api/users";
import type { UserProfile } from "@/types/api";

interface Props {
  profile: UserProfile;
  isOwnProfile: boolean;
}

export function ProfileHeader({ profile, isOwnProfile }: Props) {
  const queryClient = useQueryClient();
  const displayName =
    profile.displayName ?? profile.name ?? profile.username ?? "Unknown";
  const avatarUri = profile.avatarUrl ?? profile.image;

  const { mutate: doFollow, isPending } = useMutation({
    mutationFn: () => toggleFollow(profile.username),
    onSuccess: ({ following }) => {
      queryClient.setQueryData(
        ["userProfile", profile.username],
        (old: UserProfile | undefined) =>
          old
            ? {
                ...old,
                isFollowing: following,
                stats: {
                  ...old.stats,
                  followerCount: following
                    ? old.stats.followerCount + 1
                    : old.stats.followerCount - 1,
                },
              }
            : old
      );
    },
  });

  return (
    <View style={styles.container}>
      <Image
        source={{ uri: avatarUri ?? undefined }}
        style={styles.avatar}
        contentFit="cover"
        
      />
      <Text style={styles.displayName}>{displayName}</Text>
      <Text style={styles.username}>@{profile.username}</Text>

      {profile.bio && <Text style={styles.bio}>{profile.bio}</Text>}

      {/* Stats */}
      <View style={styles.stats}>
        <StatItem label="Games" value={profile.stats.gamesLogged} />
        <StatItem label="Reviews" value={profile.stats.reviewCount} />
        <StatItem label="Followers" value={profile.stats.followerCount} />
        <StatItem label="Following" value={profile.stats.followingCount} />
      </View>

      {/* Follow button */}
      {!isOwnProfile && (
        <TouchableOpacity
          style={[
            styles.followButton,
            profile.isFollowing && styles.followButtonActive,
          ]}
          onPress={() => doFollow()}
          disabled={isPending}
        >
          {isPending ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text
              style={[
                styles.followButtonText,
                profile.isFollowing && styles.followButtonTextActive,
              ]}
            >
              {profile.isFollowing ? "Following" : "Follow"}
            </Text>
          )}
        </TouchableOpacity>
      )}
    </View>
  );
}

function StatItem({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.statItem}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    paddingTop: 24,
    paddingBottom: 20,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#1e1e22",
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#1a1a1e",
    marginBottom: 12,
  },
  displayName: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "700",
  },
  username: {
    color: "#666",
    fontSize: 14,
    marginTop: 2,
  },
  bio: {
    color: "#9ca3af",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 8,
    maxWidth: 300,
  },
  stats: {
    flexDirection: "row",
    gap: 24,
    marginTop: 16,
  },
  statItem: {
    alignItems: "center",
    gap: 2,
  },
  statValue: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
  },
  statLabel: {
    color: "#666",
    fontSize: 11,
  },
  followButton: {
    marginTop: 16,
    paddingHorizontal: 32,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: "#3b82f6",
    minWidth: 120,
    alignItems: "center",
  },
  followButtonActive: {
    backgroundColor: "#1a2e4a",
  },
  followButtonText: {
    color: "#3b82f6",
    fontSize: 14,
    fontWeight: "600",
  },
  followButtonTextActive: {
    color: "#3b82f6",
  },
});
