/**
 * FALC accessibility theme.
 *
 * This module is deliberately free of React Native imports so it can be unit
 * tested directly in Node with `tsx --test`. Every visual token used by the app
 * is derived from the user's accessibility preferences.
 */

export type TextScale = "normal" | "large" | "xlarge";
export type SpeechRate = "slow" | "normal";

export interface AccessibilityPrefs {
  textScale: TextScale;
  highContrast: boolean;
  dysMode: boolean;
  speechRate: SpeechRate;
}

export const DEFAULT_ACCESSIBILITY_PREFS: AccessibilityPrefs = {
  textScale: "normal",
  highContrast: false,
  dysMode: false,
  speechRate: "normal",
};

/** Minimum touch target recommended by WCAG 2.2 (AAA) and Apple HIG. */
export const MIN_TOUCH_TARGET = 48;
/** Large primary buttons and checkbox rows. */
export const LARGE_TOUCH_TARGET = 56;
/** Dedicated checkbox touch target. */
export const CHECKBOX_TOUCH_TARGET = 52;

export interface ThemePalette {
  bg: string;
  surface: string;
  surfaceMuted: string;
  surfaceSand: string;
  surfaceLavender: string;
  surfaceBlush: string;
  surfaceSage: string;
  text: string;
  muted: string;
  primary: string;
  primarySoft: string;
  primaryText: string;
  border: string;
  borderStrong: string;
  /**
   * Outline for interactive controls (chips, switches, checkbox rings, reset
   * buttons). Guaranteed >= 3:1 against `bg`, `surface`, `primarySoft`,
   * `surfaceSand`, `surfaceLavender`, `surfaceBlush` and `surfaceSage` in
   * every palette so WCAG 1.4.11 non-text contrast always holds. Keep the
   * softer `border` token for decorative card edges only.
   */
  controlBorder: string;
  successBg: string;
  successText: string;
  warnBg: string;
  warnText: string;
  dangerBg: string;
  dangerText: string;
}

export interface ThemeFonts {
  display: string;
  displayMedium: string;
  body: string;
  bodyMedium: string;
  bodySemiBold: string;
  bodyBold: string;
  mono: string;
  monoMedium: string;
  monoSemiBold: string;
}

/** Lucis FALC typography: editorial Newsreader display, Instrument Sans body, Plex mono. */
export const STANDARD_FONTS: ThemeFonts = {
  display: "Newsreader_400Regular",
  displayMedium: "Newsreader_500Medium",
  body: "InstrumentSans_400Regular",
  bodyMedium: "InstrumentSans_500Medium",
  bodySemiBold: "InstrumentSans_600SemiBold",
  bodyBold: "InstrumentSans_700Bold",
  mono: "IBMPlexMono_400Regular",
  monoMedium: "IBMPlexMono_500Medium",
  monoSemiBold: "IBMPlexMono_600SemiBold",
};

/** Dyslexia mode swaps the serif display face for a legible sans semi-bold. */
export const DYS_FONTS: ThemeFonts = {
  ...STANDARD_FONTS,
  display: "InstrumentSans_600SemiBold",
  displayMedium: "InstrumentSans_600SemiBold",
};

export interface ThemeTokens extends ThemePalette {
  baseFontSize: number;
  headingFontSize: number;
  smallFontSize: number;
  letterSpacing: number;
  lineHeightMultiplier: number;
  isHighContrast: boolean;
  borderWidth: number;
  isDysMode: boolean;
  elevationEnabled: boolean;
  auraEnabled: boolean;
  fonts: ThemeFonts;
}

/**
 * Light "Lucis FALC AAA" palette. Every text colour clears WCAG AAA (7:1) on
 * all eight light surfaces, and `controlBorder` clears WCAG 1.4.11 (3:1).
 */
const LIGHT_PALETTE: ThemePalette = {
  bg: "#F9F9F6",
  surface: "#FFFFFF",
  surfaceMuted: "#F4F3EC",
  surfaceSand: "#F4F3EC",
  surfaceLavender: "#EEECF9",
  surfaceBlush: "#F9EFEF",
  surfaceSage: "#E7F2EE",
  text: "#151918",
  muted: "#494F4E",
  primary: "#151918",
  primarySoft: "#F4F3EC",
  primaryText: "#FFFFFF",
  border: "#E4E6E9",
  borderStrong: "#C9CBC8",
  controlBorder: "#5F6664",
  successBg: "#E6F3EB",
  successText: "#15522F",
  warnBg: "#FBF2DF",
  warnText: "#7A3B00",
  dangerBg: "#FCEAEA",
  dangerText: "#8C1D1D",
};

/** High-contrast dark palette (pure black background, pure white text). */
const HIGH_CONTRAST_PALETTE: ThemePalette = {
  bg: "#000000",
  surface: "#111111",
  surfaceMuted: "#1C1C1C",
  surfaceSand: "#141414",
  surfaceLavender: "#141414",
  surfaceBlush: "#141414",
  surfaceSage: "#141414",
  text: "#FFFFFF",
  muted: "#E5E7EB",
  primary: "#FACC15",
  primarySoft: "#2A2400",
  primaryText: "#000000",
  border: "#FFFFFF",
  borderStrong: "#FFFFFF",
  controlBorder: "#FFFFFF",
  successBg: "#052E16",
  successText: "#BBF7D0",
  warnBg: "#451A03",
  warnText: "#FDE68A",
  dangerBg: "#450A0A",
  dangerText: "#FECACA",
};

interface FontScale {
  baseFontSize: number;
  headingFontSize: number;
  smallFontSize: number;
}

const FONT_SCALES: Record<TextScale, FontScale> = {
  normal: { baseFontSize: 17, headingFontSize: 22, smallFontSize: 14 },
  large: { baseFontSize: 20, headingFontSize: 26, smallFontSize: 16 },
  xlarge: { baseFontSize: 24, headingFontSize: 30, smallFontSize: 18 },
};

/**
 * Builds the complete design tokens for the given accessibility preferences.
 */
export function getThemeTokens(prefs: AccessibilityPrefs): ThemeTokens {
  const palette = prefs.highContrast ? HIGH_CONTRAST_PALETTE : LIGHT_PALETTE;
  const fontScale = FONT_SCALES[prefs.textScale] ?? FONT_SCALES.normal;

  return {
    ...palette,
    ...fontScale,
    letterSpacing: prefs.dysMode ? 1.2 : 0,
    lineHeightMultiplier: prefs.dysMode ? 1.7 : 1.45,
    isHighContrast: prefs.highContrast,
    borderWidth: prefs.highContrast ? 2 : 1,
    isDysMode: prefs.dysMode,
    elevationEnabled: !prefs.highContrast,
    auraEnabled: !prefs.highContrast,
    fonts: prefs.dysMode ? DYS_FONTS : STANDARD_FONTS,
  };
}

/** Rounded line height for a font size, using the current preference ratio. */
export function lineHeightFor(fontSize: number, tokens: ThemeTokens): number {
  return Math.round(fontSize * tokens.lineHeightMultiplier);
}

/**
 * Optical tracking for headings. Large type tightens slightly; dyslexia mode
 * always loosens it instead so letters stay distinct.
 */
export function headingTracking(fontSize: number, tokens: ThemeTokens): number {
  if (tokens.isDysMode) {
    return tokens.letterSpacing;
  }
  if (fontSize >= 28) {
    return -0.7;
  }
  if (fontSize >= 22) {
    return -0.5;
  }
  if (fontSize >= 18) {
    return -0.3;
  }
  return 0;
}

/** Compact heading leading: tight for display type, airy in dyslexia mode. */
export function headingLineHeightFor(
  fontSize: number,
  tokens: ThemeTokens,
): number {
  return Math.round(fontSize * (tokens.isDysMode ? 1.45 : 1.2));
}

/** Platform-neutral card shadow descriptor (RN `ShadowStyleIOS` subset). */
export interface CardShadowStyle {
  shadowColor?: string;
  shadowOffset?: { width: number; height: number };
  shadowOpacity?: number;
  shadowRadius?: number;
  elevation?: number;
}

/**
 * Cards float in the light theme and stay flat in high contrast, where borders
 * already carry all of the separation.
 */
export function getCardShadow(tokens: ThemeTokens): CardShadowStyle {
  if (!tokens.elevationEnabled) {
    return {};
  }
  return {
    shadowColor: tokens.text,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 16,
    elevation: 2,
  };
}

/**
 * Floating pill shadow used by the Lucis bottom navigation and filter pills.
 * Stays flat in high contrast where hard borders carry the separation.
 */
export function getPillShadow(tokens: ThemeTokens): CardShadowStyle {
  if (!tokens.elevationEnabled) {
    return {};
  }
  return {
    shadowColor: tokens.text,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 4,
  };
}
