import { describe, expect, it } from "vitest";
import { colors, fonts } from "@courtside/shared";
import { getTheme } from "./theme";

describe("getTheme", () => {
  it("maps Day Session tokens from @courtside/shared", () => {
    const theme = getTheme("light");
    expect(theme.scheme).toBe("light");
    expect(theme.background).toBe(colors.day.background);
    expect(theme.surface).toBe(colors.day.surface);
    expect(theme.primary).toBe(colors.day.primary);
    expect(theme.accent).toBe(colors.day.accent);
    expect(theme.text).toBe(colors.day.text);
    expect(theme.fonts).toEqual(fonts);
  });

  it("maps Night Session tokens from @courtside/shared", () => {
    const theme = getTheme("dark");
    expect(theme.scheme).toBe("dark");
    expect(theme.background).toBe(colors.night.background);
    expect(theme.surface).toBe(colors.night.surface);
    expect(theme.primary).toBe(colors.night.primary);
    expect(theme.accent).toBe(colors.night.accent);
    expect(theme.text).toBe(colors.night.text);
    expect(theme.textMuted).toBe(colors.night.textMuted);
    expect(theme.fonts).toEqual(fonts);
  });

  it("defaults null/undefined color scheme to Day Session", () => {
    expect(getTheme(null).scheme).toBe("light");
    expect(getTheme(undefined).scheme).toBe("light");
  });
});
