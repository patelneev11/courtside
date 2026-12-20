// Design tokens from the spec (I.E). Day Session = light, Night Session = dark.

export const colors = {
  day: {
    background: "#F9F9F7",
    surface: "#EFECE6",
    primary: "#C85A32",
    accent: "#1B4332",
    text: "#1A1A1A",
  },
  night: {
    background: "#111315",
    surface: "#1A1F1E",
    primary: "#E06D44",
    accent: "#245943",
    text: "#F4F4F2",
    textMuted: "#9CA3AF",
  },
} as const;

export const fonts = {
  /** All UI text. */
  sans: "Inter",
  /** Only live metrics, UTR ratings, heart rate and biomechanical angles. */
  mono: "JetBrains Mono",
} as const;
