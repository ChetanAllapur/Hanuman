export const darkColors = {
  background: "#050506",
  surface: "#111113",
  surfaceAlt: "#1c1c1f",
  surfaceElevated: "#232326",
  border: "#2a2a2e",
  borderLight: "#3a3a40",
  text: "#f0f0f2",
  textSecondary: "#d4d4d8",
  muted: "#8e8e96",
  saffron: "#F2811D",
  saffronDark: "#D66A1E",
  saffronLight: "#FFAA5C",
  saffronGlow: "rgba(242,129,29,0.15)",
  saffronGlowStrong: "rgba(242,129,29,0.25)",
  danger: "#ef4444",
  success: "#22c55e",
  overlay: "rgba(0,0,0,0.75)",
  overlayLight: "rgba(0,0,0,0.5)",
  cardGradientStart: "rgba(242,129,29,0.06)",
  cardGradientEnd: "rgba(242,129,29,0.0)",
  white: "#ffffff",
};

export const lightColors = {
  background: "#f7f7fa",
  surface: "#ffffff",
  surfaceAlt: "#f2f2f5",
  surfaceElevated: "#e9e9ef",
  border: "#e2e2e8",
  borderLight: "#ededf1",
  text: "#1a1a1e",
  textSecondary: "#44444a",
  muted: "#7c7c86",
  saffron: "#D9700E",
  saffronDark: "#B85C0D",
  saffronLight: "#F09030",
  saffronGlow: "rgba(217,112,14,0.06)",
  saffronGlowStrong: "rgba(217,112,14,0.12)",
  danger: "#dc2626",
  success: "#16a34a",
  overlay: "rgba(247,247,250,0.92)",
  overlayLight: "rgba(247,247,250,0.7)",
  cardGradientStart: "rgba(217,112,14,0.04)",
  cardGradientEnd: "rgba(217,112,14,0.0)",
  white: "#ffffff",
};

// Default export (backward compat)
export const colors = darkColors;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
  xxl: 40,
};

export const radius = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  xxl: 36,
  pill: 999,
};

export const darkShadows = {
  card: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  glow: {
    shadowColor: "#F2811D",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 8,
  },
  soft: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
};

export const lightShadows = {
  card: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  glow: {
    shadowColor: "#E8710C",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 5,
  },
  soft: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
};

export const shadows = darkShadows;
