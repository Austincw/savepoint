import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  TextInput,
  Switch,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { logGame } from "@/api/logs";
import type { CompletionStatus, GameLogEntry } from "@/types/api";
import { StarRatingInput } from "../rating/StarRatingInput";

const STATUSES: { value: CompletionStatus; label: string }[] = [
  { value: "PLAYING", label: "Playing" },
  { value: "BEATEN", label: "Beaten" },
  { value: "COMPLETED", label: "Completed" },
  { value: "DROPPED", label: "Dropped" },
  { value: "WANT_TO_PLAY", label: "Want to Play" },
  { value: "BACKLOG", label: "Backlog" },
  { value: "SHELVED", label: "Shelved" },
];

interface Props {
  visible: boolean;
  onClose: () => void;
  gameSlug: string;
  gameTitle: string;
  existingLog?: GameLogEntry | null;
  onSaved?: (log: GameLogEntry) => void;
}

export function LogBottomSheet({
  visible,
  onClose,
  gameSlug,
  gameTitle,
  existingLog,
  onSaved,
}: Props) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<CompletionStatus>(
    existingLog?.status ?? "PLAYING"
  );
  const [rating, setRating] = useState<number>(existingLog?.rating ?? 0);
  const [hours, setHours] = useState(
    existingLog?.playtimeMinutes
      ? String(Math.floor(existingLog.playtimeMinutes / 60))
      : ""
  );
  const [minutes, setMinutes] = useState(
    existingLog?.playtimeMinutes
      ? String(existingLog.playtimeMinutes % 60)
      : ""
  );
  const [isPrivate, setIsPrivate] = useState(existingLog?.isPrivate ?? false);

  const { mutate, isPending } = useMutation({
    mutationFn: () => {
      const h = parseInt(hours || "0", 10);
      const m = parseInt(minutes || "0", 10);
      const playtime = h * 60 + m || null;
      return logGame({
        gameSlug,
        status,
        rating: rating > 0 ? rating : null,
        playtimeMinutes: playtime,
        isPrivate,
      });
    },
    onSuccess: (log) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["game", gameSlug] });
      queryClient.invalidateQueries({ queryKey: ["myLog", gameSlug] });
      onSaved?.(log);
      onClose();
    },
    onError: () => {
      Alert.alert("Error", "Failed to save log. Please try again.");
    },
  });

  const handleStatusSelect = useCallback((s: CompletionStatus) => {
    Haptics.selectionAsync();
    setStatus(s);
  }, []);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {/* Handle */}
        <View style={styles.handle} />

        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title} numberOfLines={1}>
            {gameTitle}
          </Text>
          <TouchableOpacity onPress={onClose} hitSlop={8}>
            <Text style={styles.closeBtn}>✕</Text>
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
          {/* Status */}
          <Text style={styles.sectionLabel}>Status</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.statusRow}
          >
            {STATUSES.map((s) => (
              <TouchableOpacity
                key={s.value}
                style={[
                  styles.statusChip,
                  status === s.value && styles.statusChipActive,
                ]}
                onPress={() => handleStatusSelect(s.value)}
              >
                <Text
                  style={[
                    styles.statusChipText,
                    status === s.value && styles.statusChipTextActive,
                  ]}
                >
                  {s.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Rating */}
          <Text style={styles.sectionLabel}>Rating</Text>
          <View style={styles.ratingRow}>
            <StarRatingInput value={rating} onChange={setRating} size={36} />
            {rating > 0 && (
              <TouchableOpacity
                onPress={() => setRating(0)}
                style={styles.clearRating}
              >
                <Text style={styles.clearRatingText}>Clear</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Playtime */}
          <Text style={styles.sectionLabel}>Playtime</Text>
          <View style={styles.playtimeRow}>
            <TextInput
              style={styles.playtimeInput}
              placeholder="0"
              placeholderTextColor="#666"
              value={hours}
              onChangeText={setHours}
              keyboardType="number-pad"
              maxLength={4}
            />
            <Text style={styles.playtimeLabel}>hr</Text>
            <TextInput
              style={styles.playtimeInput}
              placeholder="0"
              placeholderTextColor="#666"
              value={minutes}
              onChangeText={setMinutes}
              keyboardType="number-pad"
              maxLength={2}
            />
            <Text style={styles.playtimeLabel}>min</Text>
          </View>

          {/* Private */}
          <View style={styles.privateRow}>
            <Text style={styles.sectionLabel}>Private</Text>
            <Switch
              value={isPrivate}
              onValueChange={setIsPrivate}
              trackColor={{ true: "#3b82f6" }}
              thumbColor="#fff"
            />
          </View>

          <View style={{ height: 32 }} />
        </ScrollView>

        {/* Save */}
        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.saveButton, isPending && styles.saveButtonDisabled]}
            onPress={() => mutate()}
            disabled={isPending}
          >
            {isPending ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.saveButtonText}>
                {existingLog ? "Update Log" : "Log Game"}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#141418",
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: "#333",
    borderRadius: 2,
    alignSelf: "center",
    marginTop: 12,
    marginBottom: 4,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#1e1e22",
  },
  title: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "600",
    flex: 1,
    marginRight: 12,
  },
  closeBtn: {
    color: "#666",
    fontSize: 18,
  },
  scroll: {
    flex: 1,
    paddingHorizontal: 20,
  },
  sectionLabel: {
    color: "#9ca3af",
    fontSize: 12,
    fontWeight: "500",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginTop: 20,
    marginBottom: 10,
  },
  statusRow: {
    flexDirection: "row",
  },
  statusChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#2a2a2e",
    backgroundColor: "#1a1a1e",
    marginRight: 8,
  },
  statusChipActive: {
    backgroundColor: "#3b82f6",
    borderColor: "#3b82f6",
  },
  statusChipText: {
    color: "#9ca3af",
    fontSize: 13,
    fontWeight: "500",
  },
  statusChipTextActive: {
    color: "#fff",
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  clearRating: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  clearRatingText: {
    color: "#666",
    fontSize: 13,
  },
  playtimeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  playtimeInput: {
    width: 64,
    backgroundColor: "#1a1a1e",
    borderWidth: 1,
    borderColor: "#2a2a2e",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#fff",
    fontSize: 16,
    textAlign: "center",
  },
  playtimeLabel: {
    color: "#9ca3af",
    fontSize: 14,
    marginRight: 8,
  },
  privateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    borderTopWidth: 1,
    borderTopColor: "#1e1e22",
  },
  saveButton: {
    backgroundColor: "#3b82f6",
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: "center",
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
});
