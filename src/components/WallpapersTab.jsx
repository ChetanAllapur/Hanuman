import React, { useEffect, useState , useMemo} from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Download, Plus, Trash2, Upload, X } from "lucide-react-native";

import { useAuth } from "../context/AuthContext";
import {
  addDoc,
  collection,
  db,
  deleteDoc,
  deleteObject,
  doc,
  getDownloadURL,
  onSnapshot,
  orderBy,
  query,
  ref,
  serverTimestamp,
  storage,
  uploadBytes,
} from "../lib/firebase";
import { handleFirestoreError, OperationType } from "../lib/error-handler";
import { createUploadBlob, downloadImageToGallery } from "../lib/native-file-utils";
import { radius, spacing } from "../theme";
import { useTheme } from "../context/ThemeContext";

const WallpapersTab = () => {
  const { colors, shadows } = useTheme();
  const styles = useMemo(() => createStyles(colors, shadows), [colors, shadows]);

  const { isAdmin, user } = useAuth();
  const [items, setItems] = useState([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);
  const [newTitle, setNewTitle] = useState("");

  useEffect(() => {
    const q = query(collection(db, "wallpapers"), orderBy("createdAt", "desc"));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const wallpaperItems = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        }));
        setItems(wallpaperItems);
        setLoading(false);
      },
      (error) => {
        if (error instanceof Error && error.message.includes("permissions")) {
          handleFirestoreError(error, OperationType.LIST, "wallpapers");
        } else {
          console.error("Error fetching wallpapers:", error);
        }
        setLoading(false);
      }
    );

    return unsubscribe;
  }, []);

  const pickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission required", "Gallery permission is needed to pick wallpapers.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1,
    });

    if (!result.canceled) {
      setPhotoFile(result.assets[0]);
    }
  };

  const handleAdd = async () => {
    if (!user || !photoFile || !newTitle.trim()) {
      return;
    }

    setUploading(true);
    try {
      const filePath = `wallpapers/${Date.now()}-${photoFile.fileName || "image.jpg"}`;
      const storageRef = ref(storage, filePath);
      const blob = await createUploadBlob(photoFile.uri);
      const snapshot = await uploadBytes(storageRef, blob);
      const imageUrl = await getDownloadURL(snapshot.ref);

      await addDoc(collection(db, "wallpapers"), {
        imageUrl,
        filePath,
        title: newTitle.trim(),
        createdAt: serverTimestamp(),
        createdBy: user.uid,
      });

      setPhotoFile(null);
      setNewTitle("");
      setShowAddModal(false);
    } catch (error) {
      if (error instanceof Error && error.message.includes("permissions")) {
        handleFirestoreError(error, OperationType.WRITE, "wallpapers");
      } else {
        console.error("Error adding wallpaper:", error);
        Alert.alert("Upload failed", "Unable to upload the wallpaper right now.");
      }
    } finally {
      setUploading(false);
    }
  };

  const confirmDelete = (item) => {
    Alert.alert("Delete wallpaper", "Are you sure you want to delete this wallpaper?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteDoc(doc(db, "wallpapers", item.id));
            if (item.filePath) {
              await deleteObject(ref(storage, item.filePath));
            }
          } catch (error) {
            if (error instanceof Error && error.message.includes("permissions")) {
              handleFirestoreError(error, OperationType.DELETE, `wallpapers/${item.id}`);
            } else {
              console.error("Error deleting wallpaper:", error);
              Alert.alert("Delete failed", "Unable to remove the wallpaper.");
            }
          }
        },
      },
    ]);
  };

  const handleDownload = async (url, title) => {
    try {
      await downloadImageToGallery(url, title);
      Alert.alert("Saved", "Wallpaper saved to your gallery.");
    } catch (error) {
      Alert.alert("Save failed", error?.message || "Unable to save the wallpaper.");
    }
  };

  if (loading) {
    return (
      <View style={styles.centerState}>
        <ActivityIndicator color={colors.saffron} />
        <Text style={styles.stateText}>Loading divine wallpapers...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>Wallpapers</Text>
        {isAdmin && (
          <TouchableOpacity style={styles.addButton} onPress={() => setShowAddModal(true)}>
            <Plus size={20} color={colors.saffron} />
          </TouchableOpacity>
        )}
      </View>

      {items.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.stateText}>No wallpapers available yet.</Text>
        </View>
      ) : (
        <View style={styles.gridWrap}>
          {items.map((item) => (
            <View key={item.id} style={styles.wallpaperCard}>
              <Image source={{ uri: item.imageUrl }} style={styles.wallpaperImage} resizeMode="cover" />
              <View style={styles.overlay}>
                <Text style={styles.wallpaperTitle} numberOfLines={1}>
                  {item.title || "Hanuman Wallpaper"}
                </Text>
                <View style={styles.overlayActions}>
                  <TouchableOpacity style={styles.overlayButton} onPress={() => handleDownload(item.imageUrl, item.title)}>
                    <Download size={16} color="white" />
                  </TouchableOpacity>
                  {isAdmin && (
                    <TouchableOpacity style={[styles.overlayButton, styles.deleteButton]} onPress={() => confirmDelete(item)}>
                      <Trash2 size={16} color={colors.danger} />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </View>
          ))}
        </View>
      )}

      <Modal visible={showAddModal} transparent animationType="fade" onRequestClose={() => setShowAddModal(false)}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => !uploading && setShowAddModal(false)} />

          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Upload Wallpaper</Text>
              <TouchableOpacity onPress={() => !uploading && setShowAddModal(false)}>
                <X size={20} color={colors.text} />
              </TouchableOpacity>
            </View>

            <TextInput
              value={newTitle}
              onChangeText={setNewTitle}
              placeholder="Wallpaper title"
              placeholderTextColor={colors.muted}
              editable={!uploading}
              style={styles.input}
            />

            <TouchableOpacity style={styles.filePicker} onPress={pickImage} disabled={uploading}>
              <Upload size={20} color={colors.saffron} />
              <Text style={styles.filePickerText}>{photoFile?.fileName || "Select image file"}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.submitButton, uploading && styles.disabledButton]} onPress={handleAdd} disabled={uploading}>
              <View style={styles.submitButtonRow}>
                <Upload size={18} color="white" />
                <Text style={styles.submitButtonText}>{uploading ? "Uploading..." : "Upload Wallpaper"}</Text>
              </View>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

export default WallpapersTab;

const createStyles = (colors, shadows) => StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  centerState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.xxl,
    gap: spacing.sm,
  },
  stateText: {
    color: colors.muted,
    textAlign: "center",
    fontSize: 14,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  addButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.saffronGlow,
    borderWidth: 1,
    borderColor: "rgba(242,129,29,0.2)",
  },
  emptyCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
    borderRadius: radius.lg,
    padding: spacing.xxl,
    backgroundColor: colors.surface,
    alignItems: "center",
  },
  gridWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  wallpaperCard: {
    width: "48%",
    aspectRatio: 9 / 16,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  wallpaperImage: {
    width: "100%",
    height: "100%",
  },
  overlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    padding: spacing.sm,
    backgroundColor: "rgba(0,0,0,0.6)",
    gap: spacing.sm,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  wallpaperTitle: {
    color: colors.white,
    fontSize: 12,
    fontWeight: "700",
  },
  overlayActions: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  overlayButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  deleteButton: {
    backgroundColor: "rgba(239,68,68,0.15)",
    borderColor: "rgba(239,68,68,0.2)",
  },
  modalOverlay: {
    flex: 1,
    justifyContent: "center",
    padding: spacing.lg,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.overlay,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.card,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "800",
  },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 13,
    fontSize: 15,
  },
  filePicker: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.lg,
  },
  filePickerText: {
    color: colors.textSecondary,
    flex: 1,
    fontSize: 14,
  },
  submitButton: {
    backgroundColor: colors.saffron,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: "center",
    ...shadows.glow,
  },
  submitButtonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  submitButtonText: {
    color: colors.white,
    fontWeight: "800",
    fontSize: 14,
  },
  disabledButton: {
    opacity: 0.6,
  },
});
