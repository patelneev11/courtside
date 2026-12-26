import { colors, fonts } from "@courtside/shared";

export type ColorScheme = "light" | "dark";

export interface Theme {
  scheme: ColorScheme;
  background: string;
  surface: string;
  primary: string;
  accent: string;
  text: string;
  textMuted: string;
  border: string;
  errorSurface: string;
  onPrimary: string;
  onAccent: string;
  fonts: typeof fonts;
}

/**
 * Adds an alpha channel to a 6-digit hex color from `@courtside/shared`
 * so derived borders/muted text stay strictly within the shared palette.
 */
function withAlpha(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getTheme(scheme: ColorScheme | null | undefined): Theme {
  if (scheme === "dark") {
    return {
      scheme: "dark",
      background: colors.night.background,
      surface: colors.night.surface,
      primary: colors.night.primary,
      accent: colors.night.accent,
      text: colors.night.text,
      textMuted: colors.night.textMuted,
      border: withAlpha(colors.night.text, 0.15),
      errorSurface: withAlpha(colors.night.primary, 0.14),
      onPrimary: colors.night.text,
      onAccent: colors.night.text,
      fonts,
    };
  }

  return {
    scheme: "light",
    background: colors.day.background,
    surface: colors.day.surface,
    primary: colors.day.primary,
    accent: colors.day.accent,
    text: colors.day.text,
    textMuted: withAlpha(colors.day.text, 0.6),
    border: withAlpha(colors.day.text, 0.15),
    errorSurface: withAlpha(colors.day.primary, 0.1),
    onPrimary: colors.day.background,
    onAccent: colors.day.background,
    fonts,
  };
}
