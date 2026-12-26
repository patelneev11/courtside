import { colors as palette } from "@courtside/shared";

export const colors = {
  day: {
    ...palette.day,
    textMuted: "rgba(26, 26, 26, 0.72)",
    onPrimary: palette.day.background,
    onAccent: palette.day.background,
    border: palette.day.text,
  },
  night: {
    ...palette.night,
    onPrimary: palette.night.background,
    onAccent: palette.night.text,
    border: palette.night.textMuted,
  },
} as const;

export const fonts = {
  sans: "Inter, 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
  // Only live metrics, UTR, heart rate and joint angles.
  mono: "'JetBrains Mono', ui-monospace, monospace",
} as const;

export const fontSize = { caption: "0.875rem", body: "1rem", label: "1.1875rem", heading: "1.5rem", display: "2rem" } as const;
export const spacing = { xs: "0.25rem", sm: "0.5rem", md: "1rem", lg: "1.5rem", xl: "2rem" } as const;
export const radii = { control: "0.75rem", card: "1rem", pill: "9999px" } as const;
export const touchTarget = { minSize: 44 } as const;

function variables(prefix: string, values: Record<string, string>) {
  return Object.entries(values)
    .map(([key, value]) => `--cs-${prefix}${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}:${value};`)
    .join("");
}

export function getThemeCss() {
  const day = variables("", colors.day);
  const night = variables("", colors.night);
  return `
:root {
  --cs-font-sans: var(--font-inter, ${fonts.sans});
  --cs-font-mono: var(--font-jetbrains-mono, ${fonts.mono});
  --cs-touch-target: ${touchTarget.minSize}px;
  ${variables("size-", fontSize)}
  ${variables("space-", spacing)}
  ${variables("radius-", radii)}
  color-scheme: light;
  ${day}
}
@media (prefers-color-scheme: dark) { :root { color-scheme: dark; ${night} } }
[data-theme="light"] { color-scheme: light; ${day} }
[data-theme="dark"] { color-scheme: dark; ${night} }
`;
}
