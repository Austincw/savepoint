import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Switch,
  ActivityIndicator,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createList, updateList } from "@/api/lists";
import type { ListItem } from "@/types/api";

interface Props {
  visible: boolean;
  onClose: () => void;
  existing?: ListItem | null;
  onSaved?: (list: ListItem) => void;
}

export function CreateListModal({ visible, onClose, existing, onSaved }: Props) {
  const qc = useQueryClient();
  const [title, setTitle] = useState(existing?.title ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [isRanked, setIsRanked] = useState(existing?.isRanked ?? false);
  const [isPrivate, setIsPrivate] = useState(existing?.isPrivate ?? false);

  const isEditing = !!existing;

  const { mutate, isPending } = useMutation({
    mutationFn: () => {
      const payload = {
        title: title.trim(),
        description: description.trim() || undefined,
        isRanked,
        isPrivate,
      };
      return isEditing
        ? updateList(existing.id, payload)
        : createList(payload);
    },
    onSuccess: (list) => {
      qc.invalidateQueries({ queryKey: ["lists"] });
      qc.invalidateQueries({ queryKey: ["myLists"] });
      onSaved?.(list);
      onClose();
    },
    onError: () => {
      Alert.alert("Error", "Failed to save list. Please try again.");
    },
  });

  function handleSave() {
    if (!title.trim()) {
      Alert.alert("Required", "Please enter a title for your list.");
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
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        {/* Handle */}
        <View style={styles.handle} />

        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} hitSlop={8}>
            <Text style={styles.cancelBtn}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {isEditing ? "Edit List" : "New List"}
          </Text>
          <TouchableOpacity onPress={handleSave} disabled={isPending} hitSlop={8}>
            {isPending ? (
              <ActivityIndicator color="#3b82f6" size="small" />
            ) : (
              <Text style={styles.saveBtn}>Save</Text>
            )}
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
          {/* Title */}
          <Text style={styles.label}>Title</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Best RPGs of the decade"
            placeholderTextColor="#555"
            maxLength={80}
            autoFocus={!isEditing}
          />

          {/* Description */}
          <Text style={styles.label}>Description (optional)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={description}
            onChangeText={setDescription}
            placeholder="What's this list about?"
            placeholderTextColor="#555"
            multiline
            maxLength={300}
            textAlignVertical="top"
          />

          {/* Toggles */}
          <View style={styles.toggleRow}>
            <View style={styles.toggleInfo}>
              <Text style={styles.toggleLabel}>Ranked list</Text>
              <Text style={styles.toggleSub}>Show position numbers for each entry</Text>
            </View>
            <Switch
              value={isRanked}
              onValueChange={setIsRanked}
              trackColor={{ true: "#3b82f6" }}
              thumbColor="#fff"
            />
          </View>

          <View style={styles.toggleRow}>
            <View style={styles.toggleInfo}>
              <Text style={styles.toggleLabel}>Private</Text>
              <Text style={styles.toggleSub}>Only visible to you</Text>
            </View>
            <Switch
              value={isPrivate}
              onValueChange={setIsPrivate}
              trackColor={{ true: "#3b82f6" }}
              thumbColor="#fff"
            />
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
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
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#1e1e22",
  },
  headerTitle: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  cancelBtn: {
    color: "#9ca3af",
    fontSize: 15,
  },
  saveBtn: {
    color: "#3b82f6",
    fontSize: 15,
    fontWeight: "600",
  },
  scroll: {
    flex: 1,
    paddingHorizontal: 20,
  },
  label: {
    color: "#9ca3af",
    fontSize: 11,
    fontWeight: "500",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginTop: 24,
    marginBottom: 8,
  },
  input: {
    backgroundColor: "#1a1a1e",
    borderWidth: 1,
    borderColor: "#2a2a2e",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: "#fff",
    fontSize: 15,
  },
  textArea: {
    minHeight: 90,
    paddingTop: 12,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#1e1e22",
    marginTop: 8,
  },
  toggleInfo: {
    flex: 1,
    marginRight: 16,
    gap: 2,
  },
  toggleLabel: {
    color: "#fff",
    fontSize: 15,
  },
  toggleSub: {
    color: "#666",
    fontSize: 12,
  },
});
