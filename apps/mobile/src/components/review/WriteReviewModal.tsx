import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  Switch,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createReview } from "@/api/reviews";
import { StarRatingInput } from "@/components/rating/StarRatingInput";
import type { ReviewItem } from "@/types/api";

interface Props {
  visible: boolean;
  onClose: () => void;
  gameSlug: string;
  gameTitle: string;
  onSaved?: (review: ReviewItem) => void;
}

export function WriteReviewModal({
  visible,
  onClose,
  gameSlug,
  gameTitle,
  onSaved,
}: Props) {
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [hasSpoilers, setHasSpoilers] = useState(false);

  const { mutate, isPending } = useMutation({
    mutationFn: () =>
      createReview({ gameSlug, body: body.trim(), rating, hasSpoilers }),
    onSuccess: (review) => {
      qc.invalidateQueries({ queryKey: ["gameReviews", gameSlug] });
      onSaved?.(review);
      onClose();
    },
    onError: (err: Error) => {
      Alert.alert("Error", err.message || "Could not post review.");
    },
  });

  function handleSubmit() {
    if (body.trim().length < 10) {
      Alert.alert("Too Short", "Review must be at least 10 characters.");
      return;
    }
    mutate();
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.cancelBtn}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Write a Review</Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {gameTitle}
            </Text>
          </View>
          <TouchableOpacity
            onPress={handleSubmit}
            disabled={isPending || body.trim().length < 10}
            style={[
              styles.postBtn,
              (isPending || body.trim().length < 10) && styles.postBtnDisabled,
            ]}
          >
            {isPending ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.postBtnText}>Post</Text>
            )}
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.body} keyboardShouldPersistTaps="handled">
          {/* Rating */}
          <View style={styles.section}>
            <Text style={styles.label}>Rating (optional)</Text>
            <StarRatingInput
              value={rating ?? 0}
              onChange={(v) => setRating(v === 0 ? null : v)}
              size={32}
            />
          </View>

          {/* Review text */}
          <View style={styles.section}>
            <Text style={styles.label}>Your review</Text>
            <TextInput
              style={styles.textInput}
              value={body}
              onChangeText={setBody}
              placeholder="Share your thoughts on this game..."
              placeholderTextColor="#555"
              multiline
              numberOfLines={6}
              textAlignVertical="top"
              maxLength={2000}
              autoFocus
            />
            <Text style={styles.charCount}>{body.length}/2000</Text>
          </View>

          {/* Spoiler toggle */}
          <View style={styles.toggleRow}>
            <View>
              <Text style={styles.toggleLabel}>Contains spoilers</Text>
              <Text style={styles.toggleDescription}>
                Blur this review for other users by default
              </Text>
            </View>
            <Switch
              value={hasSpoilers}
              onValueChange={setHasSpoilers}
              trackColor={{ false: "#2a2a2e", true: "#1a3a6a" }}
              thumbColor={hasSpoilers ? "#3b82f6" : "#666"}
            />
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0f0f10" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#1e1e22",
    backgroundColor: "#141418",
  },
  cancelBtn: { minWidth: 60 },
  cancelText: { color: "#9ca3af", fontSize: 15 },
  headerCenter: { flex: 1, alignItems: "center" },
  headerTitle: { color: "#fff", fontSize: 16, fontWeight: "600" },
  headerSubtitle: { color: "#666", fontSize: 12, marginTop: 2 },
  postBtn: {
    backgroundColor: "#3b82f6",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    minWidth: 60,
    alignItems: "center",
  },
  postBtnDisabled: { backgroundColor: "#1a2e4a" },
  postBtnText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  body: { flex: 1 },
  section: { padding: 16 },
  label: { color: "#9ca3af", fontSize: 12, fontWeight: "500", marginBottom: 10 },
  textInput: {
    backgroundColor: "#141418",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#2a2a2e",
    color: "#fff",
    fontSize: 15,
    padding: 12,
    minHeight: 140,
    lineHeight: 22,
  },
  charCount: { color: "#555", fontSize: 11, textAlign: "right", marginTop: 6 },
  toggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: "#1e1e22",
    gap: 12,
  },
  toggleLabel: { color: "#fff", fontSize: 15 },
  toggleDescription: { color: "#666", fontSize: 12, marginTop: 2 },
});
