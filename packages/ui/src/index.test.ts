import { describe, expect, it } from "vitest";

import {
  colors,
  darkColors,
  highContrastColors,
  resolveTheme,
  themes,
} from "./index";

function luminance(hex: string) {
  const channel = (start: number) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(foreground: string, background: string) {
  const levels = [luminance(foreground), luminance(background)];
  return (Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05);
}

describe("design tokens", () => {
  it("preserves the accepted source design palette", () => {
    expect(colors.backgroundInverse).toBe("#0B1A30");
    expect(colors.actionPrimary).toBe("#1F6FEB");
    expect(colors.actionSupport).toBe("#0D8F85");
  });

  it("exposes semantic surface and accent tokens", () => {
    expect(colors.surfaceTeal).toBe("#E8F7F4");
    expect(colors.surfaceBlue).toBe("#EFF5FF");
    expect(colors.accentTeal).toBe("#12B5A8");
    expect(colors.accentTealOnInverse).toBe("#7FE3D8");
  });

  it("keeps every visual mode on the same semantic contract", () => {
    expect(Object.keys(darkColors).sort()).toEqual(Object.keys(colors).sort());
    expect(Object.keys(highContrastColors).sort()).toEqual(
      Object.keys(colors).sort(),
    );
    expect(resolveTheme("dark")).toBe(darkColors);
    expect(darkColors.backgroundApp).toBe("#0B1422");
    expect(highContrastColors.textPrimary).toBe("#000000");
  });

  it("keeps primary controls and lesson text readable in every theme", () => {
    const pairs = [
      ["textPrimary", "backgroundApp"],
      ["textAction", "surfaceBlueRaised"],
      ["textOnPrimary", "actionPrimary"],
      ["textOnStatus", "success"],
      ["textOnStatus", "warning"],
      ["textOnStatus", "error"],
      ["brandPanel", "brandCyan"],
      ["brandPanelText", "brandPanel"],
      ["brandPanelMuted", "brandPanel"],
    ] as const;

    for (const [mode, tokens] of Object.entries(themes)) {
      for (const [foreground, background] of pairs) {
        expect(
          contrast(tokens[foreground], tokens[background]),
          `${mode}: ${foreground} on ${background}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
