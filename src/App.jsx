import React, { useEffect, useRef, useState , useMemo} from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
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
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Book, Image as ImageIcon, LogOut, Music as MusicIcon, Settings, User, X , Sun, Moon} from "lucide-react-native";
import { signOut } from "firebase/auth";

import ReadingTab from "./components/ReadTab";
import MusicTab from "./components/ListenTab";
import WallpapersTab from "./components/WallpapersTab";
import LoginPage from "./components/LoginPage";
import { AuthProvider, useAuth } from "./context/AuthContext";
import {
  EmailAuthProvider,
  addDoc,
  auth,
  collection,
  db,
  getDocs,
  linkWithCredential,
  serverTimestamp,
  updatePassword,
} from "./lib/firebase";
import { handleFirestoreError, OperationType } from "./lib/error-handler";
import { radius, spacing } from "./theme";
import { ThemeProvider, useTheme } from "./context/ThemeContext";

const bgImage = require("./assets/bg-hanuman.jpg");

const initialTexts = [
  {
    language: "Hindi",
    content:
      "श्रीगुरु चरन सरोज रज निज मनु मुकुरु सुधारि।\nबरनउँ रघुबर बिमल जसु जो दायकु फल चारि॥\n\nबुद्धिहीन तनु जानिके सुमिरौं पवन-कुमार।\nबल बुधि बिद्या देहु मोहिं हरहु कलेस बिकार॥\n\nजय हनुमान ज्ञान गुन सागर।\nजय कपीस तिहुँ लोक उजागर॥\nराम दूत अतुलित बल धामा।\nअंजनि-पुत्र पवनसुत नामा॥",
  },
  {
    language: "English",
    content:
      "Shree Guru Charan Saroj Raj, Nij Manu Mukuru Sudhaari,\nBarnau Raghuvar Bimal Jasu, Jo Dayaku Phal Chaari.\n\nBudhiheen Tanu Jaanike, Sumirau Pavan Kumar,\nBal Budhi Vidya Dehu Mohi, Harahu Kalesh Bikaar.\n\nJai Hanuman Gyan Gun Sagar,\nJai Kapis Tihun Lok Ujagar.\nRam Doot Atulit Bal Dhama,\nAnjani Putra Pavan Sut Nama.",
  },
  {
    language: "Kannada",
    content:
      "ಶ್ರೀ ಗುರು ಚರಣ ಸರೋಜ ರಜ ನಿಜ ಮನು ಮುಕುರು ಸುಧಾರಿ |\nಬರನೌ ರಘುವರ ಬಿಮಲ ಜಸು ಜೋ ದಾಯಕ ಫಲ ಚಾರಿ ||\n\nಬುದ್ಧಿಹೀನ ತನು ಜಾನಿಕೇ ಸುಮಿರೌ ಪವನ ಕುಮಾರ |\nಬಲ ಬುದ್ಧಿ ವಿದ್ಯಾ ದೇಹು ಮೋಹಿ ಹರಹು ಕಲೇಸ ಬಿಕಾರ ||\n\nಜಯ ಹನುಮಾನ ಜ್ಞಾನ ಗುಣ ಸಾಗರ |\nಜಯ ಕಪೀಸ ತಿಹು ಲೋಕ ಉಜಾಗರ ||\nರಾಮ ದೂತ ಅತುಲಿತ ಬಲ ಧಾಮಾ |\nಅಂಜನಿ ಪುತ್ರ ಪವನಸುತ ನಾಮಾ ||",
  },
];

const tabs = [
  { key: "read", label: "Read", Icon: Book },
  { key: "listen", label: "Listen", Icon: MusicIcon },
  { key: "wallpapers", label: "Wallpapers", Icon: ImageIcon },
];

const AppContent = () => {
  const { colors, shadows, isDark, toggleTheme } = useTheme();
  const styles = useMemo(() => createStyles(colors, shadows), [colors, shadows]);

  const [activeTab, setActiveTab] = useState("read");
  const { user, isAdmin, loading } = useAuth();
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");

  useEffect(() => {
    const seedData = async () => {
      if (!isAdmin || !user) {
        return;
      }

      const path = "reading";
      try {
        const snapshot = await getDocs(collection(db, path));
        if (snapshot.empty) {
          for (const text of initialTexts) {
            await addDoc(collection(db, path), {
              ...text,
              createdAt: serverTimestamp(),
            });
          }
        }
      } catch (error) {
        if (error instanceof Error && error.message.includes("permissions")) {
          handleFirestoreError(error, OperationType.WRITE, path);
        } else {
          console.error("Seeding error:", error);
        }
      }
    };

    if (!loading) {
      seedData();
    }
  }, [isAdmin, user, loading]);

  const handleSetPassword = async () => {
    if (!user || !user.email || !newPassword.trim()) {
      return;
    }

    setProfileLoading(true);
    setProfileError("");
    setProfileSuccess("");

    try {
      const trimmedPassword = newPassword.trim();
      const credential = EmailAuthProvider.credential(user.email, trimmedPassword);

      try {
        await linkWithCredential(user, credential);
        setProfileSuccess("Password added. Email login is now enabled for this account.");
      } catch (linkError) {
        if (
          linkError?.code === "auth/credential-already-in-use" ||
          linkError?.code === "auth/email-already-in-use"
        ) {
          await updatePassword(user, trimmedPassword);
          setProfileSuccess("Password updated successfully.");
        } else {
          throw linkError;
        }
      }

      setNewPassword("");
    } catch (error) {
      if (error?.code === "auth/requires-recent-login") {
        setProfileError("Please sign out and sign in again before changing the password.");
      } else {
        setProfileError(error?.message || "Unable to update the password right now.");
      }
    } finally {
      setProfileLoading(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Confirm Logout", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          await signOut(auth);
          setShowProfileModal(false);
        },
      },
    ]);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loaderScreen}>
        <StatusBar style={isDark ? "light" : "dark"} />
        <View style={styles.loaderGlow} />
        <View style={styles.loaderIconOuter}>
          <View style={styles.loaderIcon}>
            <Text style={styles.loaderOm}>ॐ</Text>
          </View>
        </View>
        <Text style={styles.loaderTitle}>Hanuman Bhakti</Text>
        <ActivityIndicator size="small" color={colors.saffron} style={{ marginTop: spacing.md }} />
      </SafeAreaView>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <StatusBar style={isDark ? "light" : "dark"} />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandIconOuter}>
            <View style={styles.brandIcon}>
              <Text style={styles.brandIconText}>ॐ</Text>
            </View>
          </View>
          <View style={styles.brandTextWrap}>
            <Text style={styles.title}>Hanuman Bhakti</Text>
            <Text style={styles.subtitle}>भक्ति • संगीत • दर्शन</Text>
          </View>
        </View>

        <View style={styles.headerActions}>
        <TouchableOpacity style={styles.themeToggle} onPress={toggleTheme} activeOpacity={0.7}>
          {isDark ? <Sun size={18} color={colors.saffron} /> : <Moon size={18} color={colors.saffron} />}
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.avatarButton}
          onPress={() => setShowProfileModal(true)}
          activeOpacity={0.7}
        >
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>
              {(user.email || "U")[0].toUpperCase()}
            </Text>
          </View>
        </TouchableOpacity>
        </View>
      </View>

      {/* Content area */}
      <View style={styles.contentArea}>
        <Image source={bgImage} style={styles.bgImage} blurRadius={25} />
        <View style={styles.bgOverlay} />
        <ScrollView contentContainerStyle={styles.content} style={activeTab === "read" ? undefined : styles.hiddenTab}>
          <ReadingTab />
        </ScrollView>
        <View style={[styles.contentFlex, activeTab === "listen" ? undefined : styles.hiddenTab]}>
          <MusicTab />
        </View>
        <ScrollView contentContainerStyle={styles.content} style={activeTab === "wallpapers" ? undefined : styles.hiddenTab}>
          <WallpapersTab />
        </ScrollView>
      </View>

      {/* Bottom navigation */}
      <View style={styles.bottomNav}>
        <View style={styles.navInner}>
          {tabs.map(({ key, label, Icon }) => {
            const active = activeTab === key;
            return (
              <TouchableOpacity
                key={key}
                style={[styles.tabButton, active && styles.tabButtonActive]}
                onPress={() => setActiveTab(key)}
                activeOpacity={0.7}
              >
                {active && <View style={styles.tabIndicator} />}
                <Icon size={21} color={active ? colors.saffron : colors.muted} />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Profile Modal */}
      <Modal visible={showProfileModal} transparent animationType="fade" onRequestClose={() => setShowProfileModal(false)}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => !profileLoading && setShowProfileModal(false)} />

          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <Settings size={18} color={colors.saffron} />
                <Text style={styles.modalTitle}>Account</Text>
              </View>
              <TouchableOpacity
                onPress={() => !profileLoading && setShowProfileModal(false)}
                style={styles.modalCloseBtn}
              >
                <X size={18} color={colors.muted} />
              </TouchableOpacity>
            </View>

            <View style={styles.profileCard}>
              <View style={styles.profileAvatar}>
                <Text style={styles.profileAvatarText}>
                  {(user.email || "U")[0].toUpperCase()}
                </Text>
              </View>
              <View style={styles.profileInfo}>
                <Text style={styles.profileName}>{user.displayName || "Devotee"}</Text>
                <Text style={styles.profileEmail}>{user.email || "No email"}</Text>
              </View>
            </View>

            {isAdmin && (
              <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>Admin Password</Text>
                <Text style={styles.sectionHint}>
                  Enable email/password login for this admin account.
                </Text>
                <TextInput
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="New password"
                  placeholderTextColor={colors.muted}
                  secureTextEntry
                  editable={!profileLoading}
                  style={styles.input}
                />

                {!!profileError && (
                  <View style={styles.msgBox}>
                    <Text style={styles.errorText}>{profileError}</Text>
                  </View>
                )}
                {!!profileSuccess && (
                  <View style={[styles.msgBox, styles.successBox]}>
                    <Text style={styles.successText}>{profileSuccess}</Text>
                  </View>
                )}

                <TouchableOpacity
                  style={[styles.primaryButton, profileLoading && styles.disabledButton]}
                  onPress={handleSetPassword}
                  disabled={profileLoading}
                  activeOpacity={0.8}
                >
                  <Text style={styles.primaryButtonText}>
                    {profileLoading ? "Saving..." : "Save Password"}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} activeOpacity={0.7}>
              <LogOut size={16} color={colors.danger} />
              <Text style={styles.logoutButtonText}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const createStyles = (colors, shadows) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  /* Loader */
  loaderScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  loaderGlow: {
    position: "absolute",
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: "rgba(242,129,29,0.06)",
  },
  loaderIconOuter: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.saffronGlow,
    alignItems: "center",
    justifyContent: "center",
  },
  loaderIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.saffron,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.glow,
  },
  loaderOm: {
    color: colors.white,
    fontSize: 32,
    fontWeight: "800",
  },
  loaderTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "800",
    marginTop: spacing.lg,
    letterSpacing: -0.3,
  },

  /* Header */
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm + 2,
    flex: 1,
  },
  brandIconOuter: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.saffronGlow,
    alignItems: "center",
    justifyContent: "center",
  },
  brandIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.saffron,
    alignItems: "center",
    justifyContent: "center",
  },
  brandIconText: {
    color: colors.white,
    fontSize: 18,
    fontWeight: "800",
  },
  brandTextWrap: {
    gap: 1,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 11,
    letterSpacing: 1,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  themeToggle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarButton: {
    padding: 2,
  },
  avatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.saffronGlow,
    borderWidth: 1.5,
    borderColor: colors.saffron,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: colors.saffron,
    fontSize: 14,
    fontWeight: "800",
  },

  /* Content */
  contentArea: {
    flex: 1,
    position: "relative",
  },
  hiddenTab: {
    display: "none",
  },
  bgImage: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
    resizeMode: "cover",
    opacity: 0.08,
  },
  bgOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.overlay,
  },
  content: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    paddingBottom: 110,
  },
  contentFlex: {
    flex: 1,
  },

  /* Bottom nav */
  bottomNav: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.md,
    paddingBottom: Platform.OS === "ios" ? spacing.lg : spacing.md,
    paddingTop: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  navInner: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  tabButton: {
    alignItems: "center",
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    position: "relative",
  },
  tabButtonActive: {
    backgroundColor: colors.saffronGlow,
  },
  tabIndicator: {
    position: "absolute",
    top: -spacing.sm,
    width: 20,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: colors.saffron,
  },
  tabLabel: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: "700",
    marginTop: 3,
    letterSpacing: 0.3,
  },
  tabLabelActive: {
    color: colors.saffron,
  },

  /* Profile modal */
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
  modalTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "800",
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceAlt,
    padding: spacing.md,
    borderRadius: radius.lg,
  },
  profileAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.saffronGlow,
    borderWidth: 2,
    borderColor: colors.saffron,
    alignItems: "center",
    justifyContent: "center",
  },
  profileAvatarText: {
    color: colors.saffron,
    fontSize: 18,
    fontWeight: "800",
  },
  profileInfo: {
    flex: 1,
    gap: 2,
  },
  profileName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  profileEmail: {
    color: colors.muted,
    fontSize: 13,
  },
  sectionBlock: {
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  sectionHint: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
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
  msgBox: {
    backgroundColor: "rgba(239,68,68,0.08)",
    borderRadius: radius.sm,
    padding: spacing.sm,
    borderLeftWidth: 3,
    borderLeftColor: colors.danger,
  },
  successBox: {
    backgroundColor: "rgba(34,197,94,0.08)",
    borderLeftColor: colors.success,
  },
  primaryButton: {
    backgroundColor: colors.saffron,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: "center",
    ...shadows.glow,
  },
  disabledButton: {
    opacity: 0.6,
  },
  primaryButtonText: {
    color: colors.white,
    fontWeight: "800",
    fontSize: 15,
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: "rgba(239,68,68,0.08)",
    borderRadius: radius.md,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.15)",
  },
  logoutButtonText: {
    color: colors.danger,
    fontWeight: "700",
    fontSize: 14,
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
  },
  successText: {
    color: colors.success,
    fontSize: 13,
  },
});
