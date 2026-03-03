import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useState } from "react";
import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { getMe, updateMe, getAvatarUploadUrl } from "@/api/users";
import { useAuthStore } from "@/store/auth-store";

export default function EditProfileScreen() {
  const qc = useQueryClient();
  const updateUser = useAuthStore((s) => s.updateUser);

  const { data: me } = useQuery({ queryKey: ["me"], queryFn: getMe });

  const [displayName, setDisplayName] = useState(me?.displayName ?? "");
  const [bio, setBio] = useState(me?.bio ?? "");
  const [avatarUri, setAvatarUri] = useState<string | null>(
    me?.avatarUrl ?? me?.image ?? null
  );
  const [uploading, setUploading] = useState(false);

  const { mutate: save, isPending } = useMutation({
    mutationFn: () =>
      updateMe({
        displayName: displayName.trim() || undefined,
        bio: bio.trim() || undefined,
        avatarUrl: avatarUri ?? undefined,
      }),
    onSuccess: (updated) => {
      qc.setQueryData(["me"], updated);
      updateUser({
        displayName: updated.displayName,
        avatarUrl: updated.avatarUrl,
      });
      router.back();
    },
    onError: () => {
      Alert.alert("Error", "Failed to save profile.");
    },
  });

  async function pickAvatar() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission required", "Please allow photo library access.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: "images",
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (result.canceled) return;

    const uri = result.assets[0].uri;
    setUploading(true);
    try {
      const { uploadUrl, publicUrl } = await getAvatarUploadUrl();
      const body = await (await fetch(uri)).blob();
      await fetch(uploadUrl, {
        method: "PUT",
        body,
        headers: { "Content-Type": "image/jpeg" },
      });
      setAvatarUri(publicUrl);
    } catch {
      Alert.alert("Upload failed", "Could not upload photo. Try again.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        {/* Avatar */}
        <TouchableOpacity style={styles.avatarWrapper} onPress={pickAvatar} disabled={uploading}>
          <Image
            source={{ uri: avatarUri ?? undefined }}
            style={styles.avatar}
            contentFit="cover"
            
          />
          {uploading ? (
            <View style={styles.avatarOverlay}>
              <ActivityIndicator color="#fff" />
            </View>
          ) : (
            <View style={styles.avatarOverlay}>
              <Text style={styles.avatarOverlayText}>Change Photo</Text>
            </View>
          )}
        </TouchableOpacity>

        {/* Display Name */}
        <View style={styles.field}>
          <Text style={styles.label}>Display Name</Text>
          <TextInput
            style={styles.input}
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="Your display name"
            placeholderTextColor="#666"
            maxLength={50}
          />
        </View>

        {/* Bio */}
        <View style={styles.field}>
          <Text style={styles.label}>Bio</Text>
          <TextInput
            style={[styles.input, styles.bioInput]}
            value={bio}
            onChangeText={setBio}
            placeholder="Tell people a bit about yourself…"
            placeholderTextColor="#666"
            multiline
            maxLength={200}
            textAlignVertical="top"
          />
          <Text style={styles.charCount}>{bio.length}/200</Text>
        </View>

        <TouchableOpacity
          style={[styles.saveButton, isPending && styles.saveButtonDisabled]}
          onPress={() => save()}
          disabled={isPending || uploading}
        >
          {isPending ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.saveButtonText}>Save Changes</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0f0f10",
  },
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 60,
    alignItems: "center",
  },
  avatarWrapper: {
    marginBottom: 32,
    position: "relative",
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#1a1a1e",
  },
  avatarOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderRadius: 50,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarOverlayText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
  },
  field: {
    width: "100%",
    marginBottom: 20,
  },
  label: {
    color: "#9ca3af",
    fontSize: 12,
    fontWeight: "500",
    textTransform: "uppercase",
    letterSpacing: 0.8,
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
    width: "100%",
  },
  bioInput: {
    minHeight: 100,
    paddingTop: 12,
  },
  charCount: {
    color: "#666",
    fontSize: 11,
    textAlign: "right",
    marginTop: 4,
  },
  saveButton: {
    backgroundColor: "#3b82f6",
    borderRadius: 12,
    paddingVertical: 15,
    width: "100%",
    alignItems: "center",
    marginTop: 8,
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
