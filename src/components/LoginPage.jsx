import React, { useEffect, useRef, useState , useMemo} from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { ArrowRight, Eye, EyeOff, Lock, Mail, Sparkles } from "lucide-react-native";

import {
  auth,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithGoogleCredential,
} from "../lib/firebase";
import { radius, spacing } from "../theme";
import { useTheme } from "../context/ThemeContext";

const { width: SCREEN_W } = Dimensions.get("window");

GoogleSignin.configure({
  webClientId: "935097367476-942up74fen1f6b0v5c9rlb5perkn3ppp.apps.googleusercontent.com",
});

const hasGoogleConfig = Boolean(
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID
);

const formatAuthError = (error) => {
  const code = error?.code;

  if (code === "auth/invalid-credential" || code === "auth/user-not-found") {
    return "Invalid credentials. If you are new here, create an account first.";
  }

  if (code === "auth/email-already-in-use") {
    return "This email is already registered. Use Sign In instead.";
  }

  if (code === "auth/weak-password") {
    return "Please use a stronger password with at least 6 characters.";
  }

  return error?.message || "Authentication failed. Please try again.";
};

const GoogleLoginButton = ({ disabled, setError, setSuccess, styles }) => {
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleGoogleLogin = async () => {
    setError("");
    setSuccess("");
    setGoogleLoading(true);

    try {
      await GoogleSignin.hasPlayServices();
      const signInResult = await GoogleSignin.signIn();
      const idToken = signInResult?.data?.idToken;

      if (!idToken) {
        setError("Google login failed. No ID token received.");
        return;
      }

      await signInWithGoogleCredential(idToken);
    } catch (googleError) {
      if (googleError?.code !== "SIGN_IN_CANCELLED") {
        setError(formatAuthError(googleError));
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <TouchableOpacity
      style={[styles.googleButton, (disabled || googleLoading) && styles.disabledButton]}
      onPress={handleGoogleLogin}
      disabled={disabled || googleLoading}
    >
      {googleLoading ? <ActivityIndicator color="#111827" /> : <Text style={styles.googleButtonText}>Continue with Google</Text>}
    </TouchableOpacity>
  );
};

const LoginPage = () => {
  const { colors, shadows } = useTheme();
  const styles = useMemo(() => createStyles(colors, shadows), [colors, shadows]);

  const [authMode, setAuthMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);


  const handleAuth = async () => {
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      if (authMode === "login") {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else {
        await createUserWithEmailAndPassword(auth, email.trim(), password);
        setSuccess("Account created successfully. Welcome to Hanuman Bhakti.");
      }
    } catch (authError) {
      setError(formatAuthError(authError));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      await sendPasswordResetEmail(auth, email.trim());
      setSuccess("Password reset email sent. Check your inbox and spam folder.");
    } catch (resetError) {
      setError(formatAuthError(resetError));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* Decorative glow orbs */}
        <View style={styles.glowOrb1} />
        <View style={styles.glowOrb2} />

        <View style={styles.logoWrap}>
          <View style={styles.logoOuter}>
            <View style={styles.logoCircle}>
              <Text style={styles.logoText}>ॐ</Text>
            </View>
          </View>
          <Text style={styles.title}>Hanuman Bhakti</Text>
          <Text style={styles.subtitle}>Sacred darshan, bhajans & wallpapers</Text>
        </View>

        <View style={styles.card}>
          {/* Tab switcher */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tab, authMode === "login" && styles.tabActive]}
              onPress={() => { setAuthMode("login"); setError(""); setSuccess(""); }}
            >
              <Text style={[styles.tabText, authMode === "login" && styles.tabTextActive]}>Sign In</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, authMode === "signup" && styles.tabActive]}
              onPress={() => { setAuthMode("signup"); setError(""); setSuccess(""); }}
            >
              <Text style={[styles.tabText, authMode === "signup" && styles.tabTextActive]}>Create Account</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email</Text>
            <View style={styles.inputWrap}>
              <Mail size={17} color={colors.muted} />
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="name@example.com"
                placeholderTextColor={colors.muted}
                style={styles.input}
              />
            </View>
          </View>

          <View style={styles.inputGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Password</Text>
              {authMode === "login" && (
                <TouchableOpacity onPress={handleForgotPassword}>
                  <Text style={styles.helperLink}>Forgot?</Text>
                </TouchableOpacity>
              )}
            </View>
            <View style={styles.inputWrap}>
              <Lock size={17} color={colors.muted} />
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                placeholder="••••••••"
                placeholderTextColor={colors.muted}
                style={styles.input}
              />
              <TouchableOpacity onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                {showPassword ? <EyeOff size={17} color={colors.muted} /> : <Eye size={17} color={colors.muted} />}
              </TouchableOpacity>
            </View>
          </View>

          {!!error && (
            <View style={styles.messageBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}
          {!!success && (
            <View style={[styles.messageBox, styles.successBox]}>
              <Text style={styles.successText}>{success}</Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.primaryButton, loading && styles.disabledButton]}
            onPress={handleAuth}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color="white" />
            ) : (
              <View style={styles.buttonRow}>
                <Text style={styles.primaryButtonText}>
                  {authMode === "login" ? "Sign In" : "Create Account"}
                </Text>
                <ArrowRight size={18} color="white" />
              </View>
            )}
          </TouchableOpacity>

          {hasGoogleConfig && (
            <>
              <View style={styles.separatorWrap}>
                <View style={styles.separatorLine} />
                <Text style={styles.separatorText}>or</Text>
                <View style={styles.separatorLine} />
              </View>

              <GoogleLoginButton disabled={loading} setError={setError} setSuccess={setSuccess} styles={styles} />
            </>
          )}
        </View>

        <Text style={styles.footerText}>
          जय श्री राम 🙏
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export default LoginPage;

const createStyles = (colors, shadows) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flexGrow: 1,
    justifyContent: "center",
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.xl,
  },

  /* Decorative background */
  glowOrb1: {
    position: "absolute",
    top: -80,
    right: -60,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: "rgba(242,129,29,0.08)",
  },
  glowOrb2: {
    position: "absolute",
    bottom: 40,
    left: -80,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: "rgba(242,129,29,0.05)",
  },

  /* Logo */
  logoWrap: {
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  logoOuter: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.saffronGlow,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  logoCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.saffron,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.glow,
  },
  logoText: {
    color: colors.white,
    fontSize: 36,
    fontWeight: "800",
  },
  title: {
    color: colors.text,
    fontSize: 30,
    fontWeight: "900",
    textAlign: "center",
    letterSpacing: -0.5,
  },
  subtitle: {
    color: colors.muted,
    textAlign: "center",
    fontSize: 14,
    letterSpacing: 0.2,
  },

  /* Card */
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.card,
  },

  /* Tab switcher */
  tabRow: {
    flexDirection: "row",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: 3,
    marginBottom: spacing.xs,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    borderRadius: radius.md - 2,
  },
  tabActive: {
    backgroundColor: colors.surfaceElevated,
    ...shadows.soft,
  },
  tabText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "700",
  },
  tabTextActive: {
    color: colors.text,
  },

  /* Inputs */
  inputGroup: {
    gap: 6,
  },
  label: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
  },
  input: {
    flex: 1,
    color: colors.text,
    paddingVertical: 13,
    fontSize: 15,
  },
  helperLink: {
    color: colors.saffron,
    fontSize: 12,
    fontWeight: "700",
  },

  /* Messages */
  messageBox: {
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

  /* Buttons */
  primaryButton: {
    backgroundColor: colors.saffron,
    borderRadius: radius.md,
    paddingVertical: 15,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xs,
    ...shadows.glow,
  },
  disabledButton: {
    opacity: 0.6,
  },
  buttonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  primaryButtonText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.3,
  },

  /* Separator */
  separatorWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginVertical: spacing.xs,
  },
  separatorLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderLight,
  },
  separatorText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "600",
  },

  /* Google */
  googleButton: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: "center",
    ...shadows.soft,
  },
  googleButtonText: {
    color: "#1f1f1f",
    fontWeight: "800",
    fontSize: 14,
  },

  /* Footer */
  footerText: {
    color: colors.muted,
    textAlign: "center",
    fontSize: 14,
    marginTop: spacing.sm,
    letterSpacing: 0.5,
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
