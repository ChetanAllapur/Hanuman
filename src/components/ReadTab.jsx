import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import {
  ArrowLeft,
  Bold,
  ChevronRight,
  Edit3,
  GripVertical,
  Italic,
  Minus,
  Palette,
  Plus,
  Send,
  Trash2,
  Type,
  X,
} from "lucide-react-native";
import DraggableFlatList, { ScaleDecorator } from "react-native-draggable-flatlist";

import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import {
  addDoc,
  collection,
  db,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "../lib/firebase";
import { handleFirestoreError, OperationType } from "../lib/error-handler";
import { darkColors, lightColors, radius, spacing } from "../theme";

/* Known "default text" hex values from both themes — these should follow the active theme */
const DEFAULT_TEXT_HEX = new Set([
  darkColors.text.toLowerCase(),
  lightColors.text.toLowerCase(),
]);
const isDefaultTextColor = (c) =>
  !c || DEFAULT_TEXT_HEX.has(c.toLowerCase());

const FONT_SIZES = [14, 16, 18, 20, 22, 24, 28];
const DEFAULT_STYLE = { fontSize: 18, italic: false, bold: false, color: null };

/* ── Styled-range helpers ────────────────────────────────── */

function applyStyleToRange(existingRanges, selStart, selEnd, styleUpdate) {
  if (selStart >= selEnd) return existingRanges;
  const charMap = new Map();
  for (const r of existingRanges) {
    for (let i = r.start; i < r.end; i++) {
      const prev = charMap.get(i) || {};
      charMap.set(i, {
        ...prev,
        ...(r.bold != null && { bold: r.bold }),
        ...(r.italic != null && { italic: r.italic }),
        ...(r.fontSize != null && { fontSize: r.fontSize }),
        ...(r.color != null && { color: r.color }),
      });
    }
  }
  for (let i = selStart; i < selEnd; i++) {
    const prev = charMap.get(i) || {};
    charMap.set(i, { ...prev, ...styleUpdate });
  }
  const indices = [...charMap.keys()].sort((a, b) => a - b);
  if (indices.length === 0) return [];
  const compactKey = (s) =>
    `${s.bold || ""}_${s.italic || ""}_${s.fontSize || ""}_${s.color || ""}`;
  const ranges = [];
  let curr = { start: indices[0], ...charMap.get(indices[0]) };
  for (let k = 1; k < indices.length; k++) {
    const style = charMap.get(indices[k]);
    const prevStyle = charMap.get(indices[k - 1]);
    if (indices[k] === indices[k - 1] + 1 && compactKey(style) === compactKey(prevStyle)) {
      continue;
    } else {
      curr.end = indices[k - 1] + 1;
      ranges.push(curr);
      curr = { start: indices[k], ...style };
    }
  }
  curr.end = indices[indices.length - 1] + 1;
  ranges.push(curr);
  return ranges.filter((r) => r.bold || r.italic || r.fontSize || r.color);
}

function isRangeStyled(ranges, start, end, prop) {
  if (start >= end) return false;
  for (let i = start; i < end; i++) {
    const r = ranges.find((rr) => rr.start <= i && rr.end > i);
    if (!r || !r[prop]) return false;
  }
  return true;
}

function getRangeProperty(ranges, pos, prop) {
  const r = ranges.find((rr) => rr.start <= pos && rr.end > pos);
  return r ? r[prop] : undefined;
}

function getStyledSegments(text, baseStyle, ranges) {
  if (!ranges || ranges.length === 0) return [{ text, style: baseStyle }];
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const segments = [];
  let lastEnd = 0;
  for (const r of sorted) {
    const start = Math.max(0, Math.min(r.start, text.length));
    const end = Math.max(start, Math.min(r.end, text.length));
    if (start > lastEnd) {
      segments.push({ text: text.substring(lastEnd, start), style: baseStyle });
    }
    segments.push({
      text: text.substring(start, end),
      style: {
        ...baseStyle,
        ...(r.bold && { fontWeight: "700" }),
        ...(r.italic && { fontStyle: "italic" }),
        ...(r.fontSize && { fontSize: r.fontSize, lineHeight: r.fontSize * 1.6 }),
        ...(r.color && { color: r.color }),
      },
    });
    lastEnd = end;
  }
  if (lastEnd < text.length) {
    segments.push({ text: text.substring(lastEnd), style: baseStyle });
  }
  return segments;
}

/* ── Component ───────────────────────────────────────────── */

const ReadTab = () => {
  const { isAdmin, user } = useAuth();
  const { colors, shadows } = useTheme();
  const styles = useMemo(() => createStyles(colors, shadows), [colors, shadows]);

  const TEXT_COLORS = useMemo(
    () => [
      { label: "Default", value: colors.text },
      { label: "Saffron", value: colors.saffron },
      { label: "Gold", value: "#facc15" },
      { label: "Sky", value: "#38bdf8" },
      { label: "Rose", value: "#fb7185" },
      { label: "Emerald", value: "#34d399" },
      { label: "Lavender", value: "#c4b5fd" },
      { label: "White", value: "#ffffff" },
    ],
    [colors]
  );

  const [items, setItems] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formLanguage, setFormLanguage] = useState("");
  const [formContent, setFormContent] = useState("");
  const [formStyle, setFormStyle] = useState(DEFAULT_STYLE);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [styledRanges, setStyledRanges] = useState([]);

  useEffect(() => {
    // First, check for docs missing 'order' and assign them
    const initRef = collection(db, "reading");
    const initUnsub = onSnapshot(initRef, async (snap) => {
      const docsWithoutOrder = snap.docs.filter((d) => d.data().order == null);
      if (docsWithoutOrder.length > 0) {
        const ordered = snap.docs.filter((d) => d.data().order != null);
        let nextOrder = ordered.length;
        for (const d of docsWithoutOrder) {
          try {
            await updateDoc(doc(db, "reading", d.id), { order: nextOrder++ });
          } catch (e) {
            // ignore permission errors for non-admins
          }
        }
      }
    }, () => {});
    // Cleanup init listener after a short delay
    const timer = setTimeout(() => initUnsub(), 3000);

    const q = query(collection(db, "reading"), orderBy("order", "asc"));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const readingItems = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        }));
        setItems(readingItems);
        setLoading(false);
      },
      (error) => {
        if (error instanceof Error && error.message.includes("permissions")) {
          handleFirestoreError(error, OperationType.LIST, "reading");
        } else {
          console.error("Error fetching reading items:", error);
        }
        setLoading(false);
      }
    );
    return () => {
      clearTimeout(timer);
      initUnsub();
      unsubscribe();
    };
  }, []);

  // Keep selectedItem in sync with Firestore updates
  useEffect(() => {
    if (selectedItem) {
      const updated = items.find((i) => i.id === selectedItem.id);
      if (updated) {
        setSelectedItem(updated);
      } else {
        setSelectedItem(null);
      }
    }
  }, [items]);

  const openAddModal = () => {
    setEditingItem(null);
    setFormLanguage("");
    setFormContent("");
    setFormStyle(DEFAULT_STYLE);
    setStyledRanges([]);
    setSelection({ start: 0, end: 0 });
    setShowColorPicker(false);
    setShowModal(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFormLanguage(item.language || "");
    setFormContent(item.content || "");
    setFormStyle({
      fontSize: item.textStyle?.fontSize ?? DEFAULT_STYLE.fontSize,
      italic: item.textStyle?.italic ?? DEFAULT_STYLE.italic,
      bold: item.textStyle?.bold ?? DEFAULT_STYLE.bold,
      color: item.textStyle?.color ?? colors.text,
    });
    setStyledRanges(item.styledRanges || []);
    setSelection({ start: 0, end: 0 });
    setShowColorPicker(false);
    setShowModal(true);
  };

  const closeModal = () => {
    if (!submitting) {
      setShowModal(false);
      setEditingItem(null);
      setShowColorPicker(false);
    }
  };

  const handleSubmit = async () => {
    if (!user || !formLanguage.trim() || !formContent.trim()) return;
    setSubmitting(true);
    try {
      const data = {
        language: formLanguage.trim(),
        content: formContent.trim(),
        textStyle: { ...formStyle },
        styledRanges: styledRanges,
      };
      if (editingItem) {
        await updateDoc(doc(db, "reading", editingItem.id), data);
        if (selectedItem?.id === editingItem.id) {
          setSelectedItem({ ...selectedItem, ...data });
        }
      } else {
        data.createdAt = serverTimestamp();
        data.order = items.length;
        await addDoc(collection(db, "reading"), data);
      }
      closeModal();
    } catch (error) {
      if (error instanceof Error && error.message.includes("permissions")) {
        handleFirestoreError(error, editingItem ? OperationType.UPDATE : OperationType.CREATE, "reading");
      } else {
        console.error("Error saving reading item:", error);
        Alert.alert("Save failed", "Unable to save the sacred text right now.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDragEnd = async ({ data }) => {
    setItems(data);
    // Update order in Firestore
    try {
      for (let i = 0; i < data.length; i++) {
        if (data[i].order !== i) {
          await updateDoc(doc(db, "reading", data[i].id), { order: i });
        }
      }
    } catch (error) {
      console.error("Error reordering:", error);
      Alert.alert("Reorder failed", "Unable to change the order.");
    }
  };

  const confirmDelete = (item) => {
    Alert.alert("Delete language", `Are you sure you want to delete the ${item.language} version?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteDoc(doc(db, "reading", item.id));
            if (selectedItem?.id === item.id) setSelectedItem(null);
          } catch (error) {
            if (error instanceof Error && error.message.includes("permissions")) {
              handleFirestoreError(error, OperationType.DELETE, `reading/${item.id}`);
            } else {
              Alert.alert("Delete failed", "Unable to remove the selected text.");
            }
          }
        },
      },
    ]);
  };

  /* ── Format handlers (selection-aware) ─────────────────── */

  const hasSelection = selection.start !== selection.end;

  const handleFormatBold = () => {
    if (hasSelection) {
      const isBold = isRangeStyled(styledRanges, selection.start, selection.end, "bold");
      setStyledRanges((prev) =>
        applyStyleToRange(prev, selection.start, selection.end, { bold: !isBold })
      );
    } else {
      setFormStyle((p) => ({ ...p, bold: !p.bold }));
    }
  };

  const handleFormatItalic = () => {
    if (hasSelection) {
      const isItal = isRangeStyled(styledRanges, selection.start, selection.end, "italic");
      setStyledRanges((prev) =>
        applyStyleToRange(prev, selection.start, selection.end, { italic: !isItal })
      );
    } else {
      setFormStyle((p) => ({ ...p, italic: !p.italic }));
    }
  };

  const handleFontSizeChange = (delta) => {
    const currentSize = hasSelection
      ? getRangeProperty(styledRanges, selection.start, "fontSize") || formStyle.fontSize
      : formStyle.fontSize;
    const idx = FONT_SIZES.indexOf(currentSize);
    const next = idx < 0 ? 2 : idx + delta;
    if (next < 0 || next >= FONT_SIZES.length) return;
    if (hasSelection) {
      setStyledRanges((prev) =>
        applyStyleToRange(prev, selection.start, selection.end, { fontSize: FONT_SIZES[next] })
      );
    } else {
      setFormStyle((p) => ({ ...p, fontSize: FONT_SIZES[next] }));
    }
  };

  const handleColorChange = (colorValue) => {
    if (hasSelection) {
      setStyledRanges((prev) =>
        applyStyleToRange(prev, selection.start, selection.end, { color: colorValue })
      );
    } else {
      setFormStyle((p) => ({ ...p, color: colorValue }));
    }
  };

  /* ── Derived values for toolbar state ──────────────────── */
  const isBoldActive = hasSelection
    ? isRangeStyled(styledRanges, selection.start, selection.end, "bold")
    : formStyle.bold;
  const isItalicActive = hasSelection
    ? isRangeStyled(styledRanges, selection.start, selection.end, "italic")
    : formStyle.italic;
  const currentFontSize = hasSelection
    ? getRangeProperty(styledRanges, selection.start, "fontSize") || formStyle.fontSize
    : formStyle.fontSize;
  const currentColor = hasSelection
    ? getRangeProperty(styledRanges, selection.start, "color") || formStyle.color || colors.text
    : formStyle.color || colors.text;

  /* ── Render ─────────────────────────────────────────────── */

  if (loading) {
    return (
      <View style={styles.centerState}>
        <ActivityIndicator color={colors.saffron} />
        <Text style={styles.stateText}>Loading sacred texts...</Text>
      </View>
    );
  }

  if (selectedItem) {
    const ts = selectedItem.textStyle ?? DEFAULT_STYLE;
    const baseStyle = {
      fontSize: ts.fontSize ?? 18,
      fontStyle: ts.italic ? "italic" : "normal",
      fontWeight: ts.bold ? "700" : "400",
      color: isDefaultTextColor(ts.color) ? colors.text : ts.color,
      lineHeight: (ts.fontSize ?? 18) * 1.6,
    };
    const ranges = (selectedItem.styledRanges || []).map((r) => ({
      ...r,
      ...(r.color != null && {
        color: isDefaultTextColor(r.color) ? colors.text : r.color,
      }),
    }));

    return (
      <View style={styles.container}>
        <View style={styles.detailHeader}>
          <TouchableOpacity style={styles.backButton} onPress={() => setSelectedItem(null)}>
            <ArrowLeft size={18} color={colors.saffron} />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>
          {isAdmin && (
            <TouchableOpacity style={styles.editChip} onPress={() => openEditModal(selectedItem)}>
              <Edit3 size={14} color={colors.saffron} />
              <Text style={styles.editChipText}>Edit</Text>
            </TouchableOpacity>
          )}
        </View>

        <ScrollView style={styles.detailScroll} showsVerticalScrollIndicator>
          <View style={styles.detailCard}>
            <Text style={styles.detailTitle}>Hanuman Chalisa ({selectedItem.language})</Text>
            {ranges.length > 0 ? (
              <Text style={styles.detailText}>
                {getStyledSegments(selectedItem.content, baseStyle, ranges).map((seg, idx) => (
                  <Text key={idx} style={seg.style}>
                    {seg.text}
                  </Text>
                ))}
              </Text>
            ) : (
              <Text style={[styles.detailText, baseStyle]}>{selectedItem.content}</Text>
            )}
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>Select language to read Hanuman Chalisa</Text>
        {isAdmin && (
          <TouchableOpacity style={styles.addButton} onPress={openAddModal}>
            <Plus size={20} color={colors.saffron} />
          </TouchableOpacity>
        )}
      </View>

      {items.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.stateText}>No languages available yet.</Text>
        </View>
      ) : (
        <DraggableFlatList
          data={items}
          keyExtractor={(item) => item.id}
          onDragEnd={handleDragEnd}
          scrollEnabled={false}
          containerStyle={styles.listWrap}
          renderItem={({ item, drag, isActive }) => (
            <ScaleDecorator>
              <TouchableOpacity
                style={[styles.languageCard, isActive && styles.languageCardDragging]}
                onPress={() => setSelectedItem(item)}
                disabled={isActive}
              >
                {isAdmin && (
                  <TouchableOpacity onLongPress={drag} delayLongPress={150} style={styles.dragHandle}>
                    <GripVertical size={18} color={colors.muted} />
                  </TouchableOpacity>
                )}
                <View style={styles.languageInfo}>
                  <View style={styles.languageBadge}>
                    <Text style={styles.languageBadgeText}>{item.language?.[0]?.toUpperCase() || "H"}</Text>
                  </View>
                  <Text style={styles.languageTitle}>{item.language}</Text>
                </View>

                <View style={styles.cardActions}>
                  {isAdmin && (
                    <View style={styles.adminActions}>
                      <TouchableOpacity onPress={() => openEditModal(item)} hitSlop={8}>
                        <Edit3 size={18} color={colors.saffron} />
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => confirmDelete(item)} hitSlop={8}>
                        <Trash2 size={18} color={colors.danger} />
                      </TouchableOpacity>
                    </View>
                  )}
                  <ChevronRight size={18} color={colors.muted} />
                </View>
              </TouchableOpacity>
            </ScaleDecorator>
          )}
        />
      )}

      <Modal visible={showModal} transparent animationType="fade" onRequestClose={closeModal}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={closeModal} />

          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editingItem ? "Edit Language" : "Add Language"}</Text>
              <TouchableOpacity onPress={closeModal}>
                <X size={20} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalScrollContent}>
              <TextInput
                value={formLanguage}
                onChangeText={setFormLanguage}
                placeholder="Language name"
                placeholderTextColor={colors.muted}
                editable={!submitting}
                style={styles.input}
              />

              <TextInput
                value={formContent}
                onChangeText={setFormContent}
                placeholder="Paste the full Hanuman Chalisa text"
                placeholderTextColor={colors.muted}
                editable={!submitting}
                multiline
                scrollEnabled
                textAlignVertical="top"
                style={[styles.input, styles.textArea]}
                onSelectionChange={(e) => setSelection(e.nativeEvent.selection)}
              />

              {/* Selection indicator */}
              {hasSelection && (
                <View style={styles.selectionHintRow}>
                  <Text style={styles.selectionHint}>
                    Selected: {selection.end - selection.start} characters — formatting will apply to selection
                  </Text>
                </View>
              )}

              {/* Formatting toolbar */}
              <View style={styles.toolbarSection}>
                <Text style={styles.toolbarLabel}>
                  {hasSelection ? "Format Selection" : "Text Style"}
                </Text>
                <View style={styles.toolbar}>
                  <TouchableOpacity
                    style={[styles.toolBtn, isBoldActive && styles.toolBtnActive]}
                    onPress={handleFormatBold}
                  >
                    <Bold size={16} color={isBoldActive ? colors.saffron : colors.muted} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.toolBtn, isItalicActive && styles.toolBtnActive]}
                    onPress={handleFormatItalic}
                  >
                    <Italic size={16} color={isItalicActive ? colors.saffron : colors.muted} />
                  </TouchableOpacity>

                  <View style={styles.toolSep} />

                  <TouchableOpacity style={styles.toolBtn} onPress={() => handleFontSizeChange(-1)}>
                    <Minus size={14} color={colors.muted} />
                  </TouchableOpacity>
                  <View style={styles.fontSizeBadge}>
                    <Type size={12} color={colors.text} />
                    <Text style={styles.fontSizeText}>{currentFontSize}</Text>
                  </View>
                  <TouchableOpacity style={styles.toolBtn} onPress={() => handleFontSizeChange(1)}>
                    <Plus size={14} color={colors.muted} />
                  </TouchableOpacity>

                  <View style={styles.toolSep} />

                  <TouchableOpacity
                    style={[styles.toolBtn, showColorPicker && styles.toolBtnActive]}
                    onPress={() => setShowColorPicker((v) => !v)}
                  >
                    <Palette size={16} color={currentColor} />
                  </TouchableOpacity>
                </View>

                {showColorPicker && (
                  <View style={styles.colorRow}>
                    {TEXT_COLORS.map((c) => (
                      <TouchableOpacity
                        key={c.value}
                        style={[
                          styles.colorSwatch,
                          { backgroundColor: c.value },
                          currentColor === c.value && styles.colorSwatchActive,
                        ]}
                        onPress={() => handleColorChange(c.value)}
                      />
                    ))}
                  </View>
                )}

                <View style={styles.previewBox}>
                  <Text style={styles.previewLabel}>Preview</Text>
                  <Text numberOfLines={3}>
                    {getStyledSegments(
                      formContent.slice(0, 200) || "\u091C\u092F \u0939\u0928\u0941\u092E\u093E\u0928 \u091C\u094D\u091E\u093E\u0928 \u0917\u0941\u0928 \u0938\u093E\u0917\u0930...",
                      {
                        fontSize: formStyle.fontSize,
                        fontStyle: formStyle.italic ? "italic" : "normal",
                        fontWeight: formStyle.bold ? "700" : "400",
                        color: formStyle.color || colors.text,
                        lineHeight: formStyle.fontSize * 1.6,
                      },
                      styledRanges.filter((r) => r.start < 200)
                    ).map((seg, idx) => (
                      <Text key={idx} style={seg.style}>
                        {seg.text}
                      </Text>
                    ))}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.submitButton, submitting && styles.disabledButton]}
                onPress={handleSubmit}
                disabled={submitting}
              >
                <View style={styles.submitButtonRow}>
                  <Send size={18} color="white" />
                  <Text style={styles.submitButtonText}>
                    {submitting ? "Saving..." : editingItem ? "Update Text" : "Publish Text"}
                  </Text>
                </View>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

export default ReadTab;

const createStyles = (colors, shadows) =>
  StyleSheet.create({
    container: {
      flex: 1,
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

    /* Header */
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    sectionTitle: {
      color: colors.text,
      fontSize: 20,
      fontWeight: "800",
      letterSpacing: -0.3,
      flex: 1,
      marginRight: spacing.sm,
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

    /* Language cards */
    listWrap: {
      gap: spacing.sm,
    },
    languageCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: spacing.sm,
      ...shadows.soft,
    },
    languageCardDragging: {
      backgroundColor: colors.saffronGlow,
      borderColor: colors.saffron,
      ...shadows.glow,
    },
    dragHandle: {
      paddingRight: spacing.sm,
      paddingVertical: spacing.xs,
    },
    languageInfo: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      flex: 1,
    },
    languageBadge: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.saffronGlow,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: "rgba(242,129,29,0.2)",
    },
    languageBadgeText: {
      color: colors.saffron,
      fontWeight: "800",
      fontSize: 17,
    },
    languageTitle: {
      color: colors.text,
      fontSize: 16,
      fontWeight: "700",
    },
    cardActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
    },
    adminActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
    },

    /* Detail view */
    detailHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    backButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.xs,
      paddingVertical: spacing.xs,
      paddingRight: spacing.sm,
    },
    backText: {
      color: colors.saffron,
      fontWeight: "700",
      fontSize: 14,
    },
    editChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.pill,
      backgroundColor: colors.saffronGlow,
      borderWidth: 1,
      borderColor: "rgba(242,129,29,0.2)",
    },
    editChipText: {
      color: colors.saffron,
      fontWeight: "700",
      fontSize: 13,
    },
    detailScroll: {
      flex: 1,
    },
    detailCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.lg,
      gap: spacing.md,
      ...shadows.card,
    },
    detailTitle: {
      color: colors.saffron,
      fontSize: 20,
      fontWeight: "800",
      letterSpacing: -0.3,
    },
    detailText: {
      lineHeight: 28,
    },

    /* Modal */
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
      maxHeight: "85%",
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
    modalScroll: {
      flexGrow: 0,
    },
    modalScrollContent: {
      gap: spacing.md,
      paddingBottom: spacing.sm,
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
    textArea: {
      minHeight: 160,
      maxHeight: 260,
    },

    /* Selection hint */
    selectionHintRow: {
      backgroundColor: colors.saffronGlow,
      borderRadius: radius.sm,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs + 2,
    },
    selectionHint: {
      color: colors.saffron,
      fontSize: 12,
      fontWeight: "600",
    },

    /* Formatting toolbar */
    toolbarSection: {
      gap: spacing.sm,
    },
    toolbarLabel: {
      color: colors.muted,
      fontSize: 11,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 1,
    },
    toolbar: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surfaceAlt,
      borderRadius: radius.md,
      padding: 3,
      gap: 3,
    },
    toolBtn: {
      width: 34,
      height: 34,
      borderRadius: radius.sm,
      alignItems: "center",
      justifyContent: "center",
    },
    toolBtnActive: {
      backgroundColor: colors.saffronGlow,
    },
    toolSep: {
      width: StyleSheet.hairlineWidth,
      height: 18,
      backgroundColor: colors.borderLight,
      marginHorizontal: 2,
    },
    fontSizeBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 3,
      paddingHorizontal: 6,
    },
    fontSizeText: {
      color: colors.text,
      fontSize: 13,
      fontWeight: "700",
    },
    colorRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
    },
    colorSwatch: {
      width: 30,
      height: 30,
      borderRadius: 15,
      borderWidth: 2,
      borderColor: "transparent",
    },
    colorSwatchActive: {
      borderColor: colors.saffron,
      ...shadows.glow,
    },
    previewBox: {
      backgroundColor: colors.background,
      borderRadius: radius.md,
      padding: spacing.md,
      gap: spacing.xs,
      borderWidth: 1,
      borderColor: colors.border,
    },
    previewLabel: {
      color: colors.muted,
      fontSize: 10,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 1,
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
