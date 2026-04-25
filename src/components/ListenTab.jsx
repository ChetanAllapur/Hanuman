import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { Audio, InterruptionModeAndroid, InterruptionModeIOS } from "expo-av";
import {
  ChevronDown,
  Music as MusicIcon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  X,
} from "lucide-react-native";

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
import { createUploadBlob } from "../lib/native-file-utils";
import { radius, spacing } from "../theme";
import { useTheme } from "../context/ThemeContext";

const { width: SCREEN_W } = Dimensions.get("window");

const formatTime = (secs) => {
  if (!secs || secs < 0) return "0:00";
  const totalSec = Math.floor(secs);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, "0")}`;
};

const getPlaybackErrorMessage = (error) => {
  const message = error?.message || error?.serverResponse || "";

  if (
    String(error?.status_ || "").trim() === "412" ||
    message.includes("Response code: 412") ||
    message.includes("required service account")
  ) {
    return "These bhajans are currently blocked by Firebase Storage. Open Firebase Console > Storage and re-link the bucket service account, then reopen the app.";
  }

  if (message.includes("Could not load this track")) {
    return message;
  }

  return "Could not load this track. Check your connection and try again.";
};

const ListenTab = () => {
  const { colors, shadows } = useTheme();
  const styles = useMemo(() => createStyles(colors, shadows), [colors, shadows]);

  const { isAdmin, user } = useAuth();
  const [items, setItems] = useState([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showPlayer, setShowPlayer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newArtist, setNewArtist] = useState("");
  const [audioFile, setAudioFile] = useState(null);
  const progressBarWidth = useRef(0);

  const soundRef = useRef(null);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [positionSec, setPositionSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const currentItem = currentIndex >= 0 && currentIndex < items.length ? items[currentIndex] : null;
  const progress = durationSec > 0 ? positionSec / durationSec : 0;

  const unloadSound = useCallback(async () => {
    const sound = soundRef.current;
    soundRef.current = null;
    if (!sound) return;
    try {
      sound.setOnPlaybackStatusUpdate(null);
      await sound.unloadAsync();
    } catch {
      /* ignore */
    }
  }, []);

  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (isPlaying) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.1, duration: 800, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
        ])
      ).start();
    } else {
      pulseAnim.stopAnimation();
      pulseAnim.setValue(1);
    }
  }, [isPlaying, pulseAnim]);

  useEffect(() => {
    Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
      interruptionModeIOS: InterruptionModeIOS.DuckOthers,
      shouldDuckAndroid: true,
      interruptionModeAndroid: InterruptionModeAndroid.DuckOthers,
      playThroughEarpieceAndroid: false,
    }).catch(() => {});

    const q = query(collection(db, "music"), orderBy("createdAt", "desc"));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const musicItems = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        }));
        setItems(musicItems);
        setLoading(false);
      },
      (error) => {
        if (error instanceof Error && error.message.includes("permissions")) {
          handleFirestoreError(error, OperationType.LIST, "music");
        } else {
          console.error("Error fetching music:", error);
        }
        setLoading(false);
      }
    );

    return () => {
      unsubscribe();
      unloadSound();
    };
  }, [unloadSound]);

  const getPlayableUri = useCallback(async (item) => {
    if (item.filePath) {
      try {
        return await getDownloadURL(ref(storage, item.filePath));
      } catch (error) {
        if (!item.audioUrl) {
          throw error;
        }
      }
    }

    if (!item.audioUrl) {
      throw new Error("Could not load this track because it does not have a valid audio source.");
    }

    return item.audioUrl;
  }, []);

  const loadAndPlay = async (index) => {
    if (index < 0 || index >= items.length) return false;
    const item = items[index];
    await unloadSound();
    setPositionSec(0);
    setDurationSec(0);
    setIsPlaying(false);
    setCurrentIndex(index);

    try {
      const uri = await getPlayableUri(item);
      const { sound } = await Audio.Sound.createAsync(
        { uri },
        { shouldPlay: false, progressUpdateIntervalMillis: 500 },
        (status) => {
          if (!status.isLoaded) return;
          setPositionSec((status.positionMillis ?? 0) / 1000);
          setDurationSec((status.durationMillis ?? 0) / 1000);
          setIsPlaying(status.isPlaying ?? false);
          if (status.didJustFinish) {
            setIsPlaying(false);
            setPositionSec(0);
          }
        }
      );
      soundRef.current = sound;
      await sound.playAsync();
      return true;
    } catch (e) {
      console.error("Audio load error:", e);
      setCurrentIndex(-1);
      Alert.alert("Playback error", getPlaybackErrorMessage(e));
      return false;
    }
  };

  const handleTrackPress = async (item) => {
    const idx = items.findIndex((i) => i.id === item.id);
    if (idx === currentIndex) {
      setShowPlayer(true);
      return;
    }
    const started = await loadAndPlay(idx);
    if (started) {
      setShowPlayer(true);
    }
  };

  const handlePlayPause = async () => {
    const sound = soundRef.current;
    if (!sound) {
      if (currentIndex >= 0) {
        await loadAndPlay(currentIndex);
      }
      return;
    }
    try {
      const status = await sound.getStatusAsync();
      if (!status.isLoaded) return;
      if (status.isPlaying) {
        await sound.pauseAsync();
      } else {
        await sound.playAsync();
      }
    } catch (e) {
      console.error("Play/pause error:", e);
    }
  };

  const seekBy = async (deltaSec) => {
    const sound = soundRef.current;
    if (!sound) return;
    try {
      const status = await sound.getStatusAsync();
      if (!status.isLoaded || !status.durationMillis) return;
      const dur = status.durationMillis / 1000;
      const pos = (status.positionMillis ?? 0) / 1000;
      const target = Math.max(0, Math.min(pos + deltaSec, dur));
      await sound.setPositionAsync(Math.round(target * 1000));
    } catch (e) {
      console.error("Seek error:", e);
    }
  };

  const handleProgressPress = async (e) => {
    const sound = soundRef.current;
    if (!sound || !durationSec || !progressBarWidth.current) return;
    const x = e.nativeEvent.locationX;
    const fraction = Math.max(0, Math.min(x / progressBarWidth.current, 1));
    try {
      await sound.setPositionAsync(Math.round(fraction * durationSec * 1000));
    } catch (err) {
      console.error("Seek error:", err);
    }
  };

  const playPrevious = async () => {
    if (currentIndex <= 0) return;
    await loadAndPlay(currentIndex - 1);
  };

  const playNext = async () => {
    if (currentIndex < 0 || currentIndex >= items.length - 1) return;
    await loadAndPlay(currentIndex + 1);
  };

  const pickAudioFile = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: "audio/*",
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (!result.canceled) setAudioFile(result.assets[0]);
  };

  const handleAdd = async () => {
    if (!user || !audioFile || !newTitle.trim() || !newArtist.trim()) return;
    setUploading(true);
    try {
      const filePath = `music/${Date.now()}-${audioFile.name}`;
      const storageRef = ref(storage, filePath);
      const blob = await createUploadBlob(audioFile.uri);
      const snapshot = await uploadBytes(storageRef, blob, {
        contentType: audioFile.mimeType || blob.type || "audio/mpeg",
      });
      const audioUrl = await getDownloadURL(snapshot.ref);
      await addDoc(collection(db, "music"), {
        title: newTitle.trim(),
        artist: newArtist.trim(),
        audioUrl,
        filePath,
        createdAt: serverTimestamp(),
        createdBy: user.uid,
      });
      setNewTitle("");
      setNewArtist("");
      setAudioFile(null);
      setShowAddModal(false);
    } catch (error) {
      if (error instanceof Error && error.message.includes("permissions")) {
        handleFirestoreError(error, OperationType.WRITE, "music");
      } else {
        console.error("Error adding music:", error);
        Alert.alert("Upload failed", "Unable to upload the bhajan right now.");
      }
    } finally {
      setUploading(false);
    }
  };

  const confirmDelete = (item) => {
    Alert.alert("Delete bhajan", `Are you sure you want to delete "${item.title}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            if (currentItem?.id === item.id) {
              await unloadSound();
              setCurrentIndex(-1);
              setPositionSec(0);
              setDurationSec(0);
              setIsPlaying(false);
              setShowPlayer(false);
            }
            await deleteDoc(doc(db, "music", item.id));
            if (item.filePath) {
              await deleteObject(ref(storage, item.filePath));
            }
          } catch (error) {
            if (error instanceof Error && error.message.includes("permissions")) {
              handleFirestoreError(error, OperationType.DELETE, `music/${item.id}`);
            } else {
              console.error("Error deleting music:", error);
              Alert.alert("Delete failed", "Unable to remove the selected bhajan.");
            }
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={styles.centerState}>
        <ActivityIndicator color={colors.saffron} />
        <Text style={styles.stateText}>Loading bhajans...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* ——— Mini Player Bar (pinned at top) ——— */}
      {currentItem && !showPlayer && (
        <TouchableOpacity
          style={styles.miniPlayer}
          onPress={() => setShowPlayer(true)}
          activeOpacity={0.85}
        >
          <View style={styles.miniProgressTrack}>
            <View style={[styles.miniProgressFill, { width: `${progress * 100}%` }]} />
          </View>
          <View style={styles.miniPlayerContent}>
            <View style={styles.miniPlayerIcon}>
              <MusicIcon size={18} color={colors.saffron} />
            </View>
            <View style={styles.miniPlayerInfo}>
              <Text style={styles.miniPlayerTitle} numberOfLines={1}>{currentItem.title}</Text>
              <Text style={styles.miniPlayerArtist} numberOfLines={1}>{currentItem.artist || "Unknown Artist"}</Text>
            </View>
            <TouchableOpacity onPress={handlePlayPause} style={styles.miniPlayBtn}>
              {isPlaying ? <Pause size={22} color="white" /> : <Play size={22} color="white" />}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={playNext}
              disabled={currentIndex >= items.length - 1}
              style={currentIndex >= items.length - 1 ? styles.miniNextDisabled : undefined}
            >
              <SkipForward size={20} color={currentIndex >= items.length - 1 ? colors.muted : colors.text} />
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      )}

      {/* Scrollable track list */}
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.headerRow}>
          <Text style={styles.sectionTitle}>Bhajans</Text>
        {isAdmin && (
          <TouchableOpacity style={styles.addButton} onPress={() => setShowAddModal(true)}>
            <Plus size={20} color={colors.saffron} />
          </TouchableOpacity>
        )}
      </View>

      {items.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.stateText}>No audio available yet.</Text>
        </View>
      ) : (
        <View style={styles.listWrap}>
          {items.map((item, idx) => (
            <TouchableOpacity
              key={item.id}
              style={[styles.trackRow, idx === currentIndex && styles.trackRowActive]}
              onPress={() => handleTrackPress(item)}
              activeOpacity={0.7}
            >
              <View style={styles.trackIndexWrap}>
                {idx === currentIndex && isPlaying ? (
                  <View style={styles.eqBars}>
                    <View style={[styles.eqBar, styles.eqBar1]} />
                    <View style={[styles.eqBar, styles.eqBar2]} />
                    <View style={[styles.eqBar, styles.eqBar3]} />
                  </View>
                ) : (
                  <Text style={[styles.trackIndex, idx === currentIndex && styles.trackIndexActive]}>
                    {idx + 1}
                  </Text>
                )}
              </View>

              <View style={styles.trackInfo}>
                <Text style={[styles.trackTitle, idx === currentIndex && styles.trackTitleActive]} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.trackArtist} numberOfLines={1}>
                  {item.artist || "Unknown Artist"}
                </Text>
              </View>

              <View style={styles.trackActions}>
                {isAdmin && (
                  <TouchableOpacity
                    onPress={() => confirmDelete(item)}
                    hitSlop={12}
                    style={styles.deleteBtn}
                  >
                    <Trash2 size={16} color={colors.danger} />
                  </TouchableOpacity>
                )}
                <MusicIcon size={16} color={idx === currentIndex ? colors.saffron : colors.muted} />
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}
      </ScrollView>

      {/* ——— Full-Screen Player Modal ——— */}
      <Modal visible={showPlayer} animationType="slide" transparent={false} onRequestClose={() => setShowPlayer(false)}>
        <View style={styles.playerScreen}>
          {/* Top bar */}
          <View style={styles.playerTopBar}>
            <TouchableOpacity onPress={() => setShowPlayer(false)} hitSlop={12}>
              <ChevronDown size={28} color={colors.text} />
            </TouchableOpacity>
            <Text style={styles.playerTopLabel}>Now Playing</Text>
            <View style={{ width: 28 }} />
          </View>

          {/* Artwork */}
          <View style={styles.artworkContainer}>
            <Animated.View style={[styles.artworkBox, { transform: [{ scale: pulseAnim }] }]}>
              <View style={styles.artworkInner}>
                <MusicIcon size={64} color={colors.saffron} />
              </View>
            </Animated.View>
          </View>

          {/* Track info */}
          <View style={styles.playerTrackInfo}>
            <Text style={styles.playerTrackTitle} numberOfLines={2}>
              {currentItem?.title || "No Track"}
            </Text>
            <Text style={styles.playerTrackArtist} numberOfLines={1}>
              {currentItem?.artist || "Unknown Artist"}
            </Text>
          </View>

          {/* Progress bar */}
          <TouchableOpacity
            style={styles.playerProgressWrap}
            activeOpacity={0.9}
            onPress={handleProgressPress}
            onLayout={(e) => { progressBarWidth.current = e.nativeEvent.layout.width; }}
          >
            <View style={styles.playerProgressTrack}>
              <View style={[styles.playerProgressFill, { width: `${progress * 100}%` }]} />
              <View style={[styles.playerProgressThumb, { left: `${progress * 100}%` }]} />
            </View>
          </TouchableOpacity>

          {/* Time */}
          <View style={styles.playerTimeRow}>
            <Text style={styles.playerTimeText}>{formatTime(positionSec)}</Text>
            <Text style={styles.playerTimeText}>{formatTime(durationSec)}</Text>
          </View>

          {/* Controls */}
          <View style={styles.playerControls}>
            <TouchableOpacity onPress={playPrevious} disabled={currentIndex <= 0} style={styles.playerControlBtn}>
              <SkipBack size={28} color={currentIndex <= 0 ? colors.muted : colors.text} />
            </TouchableOpacity>

            <TouchableOpacity onPress={() => seekBy(-10)} style={styles.playerSeekBtn}>
              <RotateCcw size={24} color={colors.text} />
              <Text style={styles.playerSeekLabel}>10</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={handlePlayPause} style={styles.playerPlayPauseBtn}>
              {isPlaying ? <Pause size={34} color="white" /> : <Play size={34} color="white" />}
            </TouchableOpacity>

            <TouchableOpacity onPress={() => seekBy(10)} style={styles.playerSeekBtn}>
              <RotateCw size={24} color={colors.text} />
              <Text style={styles.playerSeekLabel}>10</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={playNext} disabled={currentIndex >= items.length - 1} style={styles.playerControlBtn}>
              <SkipForward size={28} color={currentIndex >= items.length - 1 ? colors.muted : colors.text} />
            </TouchableOpacity>
          </View>

          {/* Up Next */}
          <View style={styles.upNextSection}>
            <Text style={styles.upNextTitle}>Up Next</Text>
            <ScrollView style={styles.upNextScroll} showsVerticalScrollIndicator={false}>
              {items.map((item, idx) => (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.upNextRow, idx === currentIndex && styles.upNextRowActive]}
                  onPress={() => { if (idx !== currentIndex) loadAndPlay(idx); }}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.upNextIdx, idx === currentIndex && styles.upNextIdxActive]}>
                    {idx === currentIndex && isPlaying ? "▶" : idx + 1}
                  </Text>
                  <View style={styles.upNextInfo}>
                    <Text style={[styles.upNextName, idx === currentIndex && styles.upNextNameActive]} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.upNextArtist} numberOfLines={1}>{item.artist || "Unknown"}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Upload Modal */}
      <Modal visible={showAddModal} transparent animationType="fade" onRequestClose={() => setShowAddModal(false)}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => !uploading && setShowAddModal(false)} />
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Upload Bhajan</Text>
              <TouchableOpacity onPress={() => !uploading && setShowAddModal(false)}>
                <X size={20} color={colors.text} />
              </TouchableOpacity>
            </View>
            <TextInput
              value={newTitle}
              onChangeText={setNewTitle}
              placeholder="Bhajan title"
              placeholderTextColor={colors.muted}
              editable={!uploading}
              style={styles.input}
            />
            <TextInput
              value={newArtist}
              onChangeText={setNewArtist}
              placeholder="Artist name"
              placeholderTextColor={colors.muted}
              editable={!uploading}
              style={styles.input}
            />
            <TouchableOpacity style={styles.filePicker} onPress={pickAudioFile} disabled={uploading}>
              <Upload size={20} color={colors.saffron} />
              <Text style={styles.filePickerText}>{audioFile ? audioFile.name : "Select audio file"}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.submitButton, uploading && styles.disabledButton]} onPress={handleAdd} disabled={uploading}>
              <View style={styles.submitButtonRow}>
                <Upload size={18} color="white" />
                <Text style={styles.submitButtonText}>{uploading ? "Uploading..." : "Upload Bhajan"}</Text>
              </View>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

export default ListenTab;

const createStyles = (colors, shadows) => StyleSheet.create({
  outerContainer: { flex: 1 },
  container: { flex: 1, paddingHorizontal: spacing.md, paddingTop: spacing.md },
  scrollContent: { gap: spacing.sm, paddingBottom: 110 },
  centerState: {
    alignItems: "center", justifyContent: "center",
    paddingVertical: spacing.xxl, gap: spacing.sm,
  },
  stateText: { color: colors.muted, textAlign: "center", fontSize: 14 },

  /* Header */
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionTitle: { color: colors.text, fontSize: 22, fontWeight: "800", letterSpacing: -0.3 },
  addButton: {
    width: 38, height: 38, borderRadius: 19,
    alignItems: "center", justifyContent: "center",
    backgroundColor: colors.saffronGlow,
    borderWidth: 1, borderColor: "rgba(242,129,29,0.2)",
  },
  emptyCard: {
    borderWidth: 1, borderColor: colors.border, borderStyle: "dashed",
    borderRadius: radius.lg, padding: spacing.xxl,
    backgroundColor: colors.surface, alignItems: "center",
  },

  /* Track List */
  listWrap: { gap: spacing.sm },
  trackRow: {
    flexDirection: "row", alignItems: "center", gap: spacing.sm,
    paddingVertical: 14, paddingHorizontal: spacing.md, borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(0,0,0,0.1)",
  },
  trackRowActive: {
    backgroundColor: colors.saffronGlow,
  },
  trackIndexWrap: { width: 28, alignItems: "center" },
  trackIndex: { color: colors.muted, fontSize: 14, fontWeight: "600" },
  trackIndexActive: { color: colors.saffron },
  eqBars: { flexDirection: "row", alignItems: "flex-end", gap: 2, height: 16 },
  eqBar: { width: 3, backgroundColor: colors.saffron, borderRadius: 1.5 },
  eqBar1: { height: 8 },
  eqBar2: { height: 14 },
  eqBar3: { height: 10 },
  trackInfo: { flex: 1, gap: 2 },
  trackTitle: { color: colors.text, fontWeight: "700", fontSize: 15 },
  trackTitleActive: { color: colors.saffron },
  trackArtist: { color: colors.muted, fontSize: 12 },
  trackActions: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  deleteBtn: { padding: 4 },

  /* Mini Player */
  miniPlayer: {
    backgroundColor: colors.surface, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.border, overflow: "hidden",
    marginBottom: spacing.sm,
    ...shadows.card,
  },
  miniProgressTrack: { height: 2.5, backgroundColor: colors.surfaceAlt },
  miniProgressFill: { height: 2.5, backgroundColor: colors.saffron },
  miniPlayerContent: {
    flexDirection: "row", alignItems: "center", gap: spacing.sm,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
  },
  miniPlayerIcon: {
    width: 42, height: 42, borderRadius: radius.md,
    backgroundColor: colors.saffronGlow,
    alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: "rgba(242,129,29,0.15)",
  },
  miniPlayerInfo: { flex: 1, gap: 2 },
  miniPlayerTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  miniPlayerArtist: { color: colors.muted, fontSize: 11 },
  miniPlayBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: colors.saffron, alignItems: "center", justifyContent: "center",
    ...shadows.glow,
  },
  miniNextDisabled: { opacity: 0.4 },

  /* Full-Screen Player */
  playerScreen: {
    flex: 1, backgroundColor: colors.background,
    paddingTop: Platform.OS === "ios" ? 60 : 40,
    paddingHorizontal: spacing.lg,
  },
  playerTopBar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    marginBottom: spacing.lg,
  },
  playerTopLabel: {
    color: colors.muted, fontSize: 11, fontWeight: "700",
    letterSpacing: 1.5, textTransform: "uppercase",
  },

  /* Artwork */
  artworkContainer: { alignItems: "center", justifyContent: "center", paddingVertical: spacing.xl },
  artworkBox: {
    width: SCREEN_W * 0.55, height: SCREEN_W * 0.55,
    borderRadius: radius.xxl, backgroundColor: colors.surface,
    alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: colors.border,
    ...shadows.glow,
  },
  artworkInner: {
    width: SCREEN_W * 0.3, height: SCREEN_W * 0.3,
    borderRadius: SCREEN_W * 0.15,
    backgroundColor: colors.saffronGlow,
    alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: "rgba(242,129,29,0.12)",
  },

  /* Track info */
  playerTrackInfo: { alignItems: "center", gap: 6, marginBottom: spacing.md },
  playerTrackTitle: {
    color: colors.text, fontSize: 22, fontWeight: "800",
    textAlign: "center", letterSpacing: -0.3,
  },
  playerTrackArtist: { color: colors.muted, fontSize: 14 },

  /* Progress */
  playerProgressWrap: { paddingVertical: spacing.sm },
  playerProgressTrack: {
    height: 5, backgroundColor: colors.surfaceAlt,
    borderRadius: 3, position: "relative", justifyContent: "center",
  },
  playerProgressFill: { height: 5, backgroundColor: colors.saffron, borderRadius: 3 },
  playerProgressThumb: {
    position: "absolute", width: 16, height: 16, borderRadius: 8,
    backgroundColor: colors.saffron, marginLeft: -8, top: -5.5,
    ...shadows.glow,
  },
  playerTimeRow: { flexDirection: "row", justifyContent: "space-between", marginTop: -2 },
  playerTimeText: { color: colors.muted, fontSize: 12, fontWeight: "500" },

  /* Controls */
  playerControls: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: spacing.xl, marginTop: spacing.md, marginBottom: spacing.md,
  },
  playerControlBtn: { padding: spacing.xs },
  playerSeekBtn: { alignItems: "center", justifyContent: "center", padding: spacing.xs },
  playerSeekLabel: { color: colors.textSecondary, fontSize: 9, fontWeight: "700", marginTop: -2 },
  playerPlayPauseBtn: {
    width: 70, height: 70, borderRadius: 35,
    backgroundColor: colors.saffron,
    alignItems: "center", justifyContent: "center",
    ...shadows.glow,
  },

  /* Up Next */
  upNextSection: { flex: 1, marginTop: spacing.sm },
  upNextTitle: {
    color: colors.muted, fontSize: 11, fontWeight: "700",
    marginBottom: spacing.sm, letterSpacing: 1.5, textTransform: "uppercase",
  },
  upNextScroll: { flex: 1 },
  upNextRow: {
    flexDirection: "row", alignItems: "center", gap: spacing.sm,
    paddingVertical: 10, paddingHorizontal: spacing.sm, borderRadius: radius.sm,
  },
  upNextRowActive: { backgroundColor: colors.saffronGlow },
  upNextIdx: { width: 24, color: colors.muted, fontSize: 13, fontWeight: "600", textAlign: "center" },
  upNextIdxActive: { color: colors.saffron },
  upNextInfo: { flex: 1, gap: 2 },
  upNextName: { color: colors.text, fontSize: 14, fontWeight: "700" },
  upNextNameActive: { color: colors.saffron },
  upNextArtist: { color: colors.muted, fontSize: 11 },

  /* Upload Modal */
  modalOverlay: { flex: 1, justifyContent: "center", padding: spacing.lg },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay },
  modalCard: {
    backgroundColor: colors.surface, borderRadius: radius.xl,
    borderWidth: 1, borderColor: colors.border, padding: spacing.lg,
    gap: spacing.md, ...shadows.card,
  },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalTitle: { color: colors.text, fontSize: 18, fontWeight: "800" },
  input: {
    backgroundColor: colors.surfaceAlt, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, color: colors.text,
    paddingHorizontal: spacing.md, paddingVertical: 13, fontSize: 15,
  },
  filePicker: {
    flexDirection: "row", alignItems: "center", gap: spacing.sm,
    backgroundColor: colors.surfaceAlt, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, borderStyle: "dashed",
    paddingHorizontal: spacing.md, paddingVertical: spacing.lg,
  },
  filePickerText: { color: colors.textSecondary, flex: 1, fontSize: 14 },
  submitButton: {
    backgroundColor: colors.saffron, borderRadius: radius.md,
    paddingVertical: 14, alignItems: "center", ...shadows.glow,
  },
  submitButtonRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  submitButtonText: { color: colors.white, fontWeight: "800", fontSize: 14 },
  disabledButton: { opacity: 0.6 },
});
