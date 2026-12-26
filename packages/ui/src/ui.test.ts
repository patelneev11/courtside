import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Alert, Badge, Button, Card, Chip, Input, Metric, colors, fonts, getThemeCss, touchTarget } from "./index";

function channels(hex: string) {
  return hex.slice(1).match(/../g)!.map((channel) => Number.parseInt(channel, 16));
}

function luminance(rgb: number[]) {
  return rgb.reduce((result, channel, index) => {
    const srgb = channel / 255;
    const linear = srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
    return result + linear * [0.2126, 0.7152, 0.0722][index];
  }, 0);
}

function contrast(foreground: string, background: string) {
  const backdrop = channels(background);
  const rgba = foreground.match(/^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/);
  const text = rgba
    ? backdrop.map((channel, index) => Number(rgba[index + 1]) * Number(rgba[4]) + channel * (1 - Number(rgba[4])))
    : channels(foreground);
  const a = luminance(text);
  const b = luminance(backdrop);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe("Foundation tokens", () => {
  it("preserves the manual’s colors and type families", () => {
    expect(colors.day).toMatchObject({
      background: "#F9F9F7", surface: "#EFECE6", primary: "#C85A32",
      accent: "#1B4332", text: "#1A1A1A", textMuted: "rgba(26, 26, 26, 0.72)",
    });
    expect(colors.night).toMatchObject({
      background: "#111315", surface: "#1A1F1E", primary: "#E06D44",
      accent: "#245943", text: "#F4F4F2", textMuted: "#9CA3AF",
    });
    expect(fonts).toEqual({
      sans: "Inter, 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
      mono: "'JetBrains Mono', ui-monospace, monospace",
    });
  });

  it("publishes a 44px control target plus automatic and explicit themes", () => {
    expect(touchTarget.minSize).toBeGreaterThanOrEqual(44);
    const css = getThemeCss();
    expect(css).toContain(`--cs-touch-target: ${touchTarget.minSize}px`);
    expect(css).toContain(":root");
    expect(css).toContain("@media (prefers-color-scheme: dark)");
    expect(css).toContain('[data-theme="light"]');
    expect(css).toContain('[data-theme="dark"]');
    for (const theme of Object.values(colors)) {
      expect(css).toContain(`--cs-background:${theme.background};`);
      expect(css).toContain(`--cs-on-primary:${theme.onPrimary};`);
      expect(css).toContain(`--cs-on-accent:${theme.onAccent};`);
    }
  });

  it.each(Object.entries(colors))("meets WCAG AA contrast for %s", (name, theme) => {
    for (const background of [theme.background, theme.surface]) {
      expect(contrast(theme.text, background)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme.textMuted, background)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme.border, background)).toBeGreaterThanOrEqual(3);
      expect(contrast(theme.primary, background)).toBeGreaterThanOrEqual(3);
    }
    expect(contrast(theme.onAccent, theme.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme.onPrimary, theme.primary)).toBeGreaterThanOrEqual(name === "day" ? 3 : 4.5);
  });
});

describe("Foundation markup", () => {
  it("uses native buttons and blocks activation while loading or disabled", () => {
    const button = renderToStaticMarkup(h(Button, {}, "Continue"));
    expect(button).toContain('type="button"');
    expect(button).not.toContain("disabled");
    const loading = renderToStaticMarkup(h(Button, { loading: true }, "Sending link…"));
    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain('disabled=""');
    expect(renderToStaticMarkup(h(Button, { disabled: true }, "Continue"))).toContain('disabled=""');
  });

  it("labels inputs and preserves hint, error, and caller descriptions", () => {
    const empty = renderToStaticMarkup(h(Input, { label: "Email" }));
    const generatedId = empty.match(/<input[^>]* id="([^"]+)"/)?.[1];
    expect(generatedId).toBeTruthy();
    expect(empty).toContain(`for="${generatedId}"`);
    expect(empty).not.toContain("aria-describedby");
    expect(empty).not.toContain("aria-invalid");
    const invalid = renderToStaticMarkup(h(Input, {
      id: "email", label: "Email", hint: "Use your email", error: "Email required",
      "aria-describedby": "instructions",
    }));
    expect(invalid).toContain('for="email"');
    expect(invalid).toContain('aria-invalid="true"');
    expect(invalid).toContain('aria-describedby="instructions email-hint email-error"');
    expect(invalid).toContain('id="email-hint">Use your email');
    expect(invalid).toContain('id="email-error" class="cs-field-error">Email required');
  });

  it("exposes a chip’s selection and disabled state", () => {
    expect(renderToStaticMarkup(h(Chip, {}, "9:00 AM"))).toContain('aria-pressed="false"');
    const pressed = renderToStaticMarkup(h(Chip, { pressed: true }, "10:00 AM"));
    expect(pressed).toContain('aria-pressed="true"');
    expect(pressed).toContain('aria-hidden="true"');
    expect(renderToStaticMarkup(h(Chip, { disabled: true }, "11:00 AM"))).toContain('disabled=""');
  });

  it("renders optional card headings, readable badges, and a labeled metric", () => {
    expect(renderToStaticMarkup(h(Card, {}, "Details"))).not.toContain("<h2");
    expect(renderToStaticMarkup(h(Card, { title: "Booking", subtitle: "A court" })))
      .toContain('class="cs-card-title">Booking</h2><p class="cs-card-subtitle">A court');
    expect(renderToStaticMarkup(h(Badge, { variant: "accent", children: "Available" })))
      .toContain('class="cs-badge cs-badge--accent">Available');
    expect(renderToStaticMarkup(h(Metric, { label: "UTR", value: 4.25 }))).toContain("<dt>UTR</dt><dd>4.25</dd>");
  });

  it("announces errors as alerts and other feedback as status", () => {
    expect(renderToStaticMarkup(h(Alert, { variant: "error", children: "Try again" }))).toContain('role="alert"');
    expect(renderToStaticMarkup(h(Alert, { variant: "success", children: "Link sent" }))).toContain('role="status"');
    expect(renderToStaticMarkup(h(Alert, { children: "Select a time" }))).toContain('role="status"');
  });
});
