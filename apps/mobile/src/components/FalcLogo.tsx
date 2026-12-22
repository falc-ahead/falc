import type { JSX } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import {
  getThemeTokens,
  headingLineHeightFor,
  type AccessibilityPrefs,
} from "../theme";

export type FalcLogoSize = "sm" | "md" | "lg";
export type FalcLogoTone = "auto" | "light" | "dark";

export interface FalcMonogramProps {
  size?: number;
  color: string;
}

/**
 * Folded-corner document monogram with a negative-space `F` cutout. Purely
 * decorative: the wordmark or surrounding heading carries its meaning for
 * assistive technology.
 */
export function FalcMonogram({
  size = 28,
  color,
}: FalcMonogramProps): JSX.Element {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 60 60"
      fill="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Path
        d="M17 3H38.5V12.5A4 4 0 0 0 42.5 16.5H52V48A9 9 0 0 1 43 57H17A9 9 0 0 1 8 48V12A9 9 0 0 1 17 3ZM22 21.5A3.5 3.5 0 0 0 18.5 25V45.25A3.25 3.25 0 0 0 25 45.25V39.5H33A3 3 0 0 0 33 33.5H25V27.5H38.5A3 3 0 0 0 38.5 21.5Z"
        fill={color}
        fillRule="evenodd"
      />
      <Path
        d="M41 3L52 14H42.5A1.5 1.5 0 0 1 41 12.5Z"
        fill={color}
      />
    </Svg>
  );
}

export interface FalcLogoProps {
  prefs: AccessibilityPrefs;
  size?: FalcLogoSize;
  tone?: FalcLogoTone;
}

const LOGO_SIZES: Record<FalcLogoSize, { monogram: number; word: number }> = {
  sm: { monogram: 20, word: 22 },
  md: { monogram: 28, word: 30 },
  lg: { monogram: 38, word: 40 },
};

const TONE_LIGHT = "#F9F9F6";
const TONE_DARK = "#151918";

/**
 * Horizontal FALC lockup pairing the folded-`F` monogram with the lowercase
 * editorial `falc` wordmark. The display face follows the theme tokens so
 * dyslexia mode automatically swaps the serif for Instrument Sans SemiBold.
 */
export function FalcLogo({
  prefs,
  size = "md",
  tone = "auto",
}: FalcLogoProps): JSX.Element {
  const tokens = getThemeTokens(prefs);
  const dimensions = LOGO_SIZES[size];
  const color =
    tone === "light" ? TONE_LIGHT : tone === "dark" ? TONE_DARK : tokens.text;
  const tracking = tokens.isDysMode ? tokens.letterSpacing : -0.6;

  return (
    <View
      style={[
        styles.row,
        {
          gap: size === "sm" ? 6 : size === "md" ? 8 : 10,
        },
      ]}
      accessible={size === "lg"}
      accessibilityRole={size === "lg" ? "header" : undefined}
    >
      <FalcMonogram size={dimensions.monogram} color={color} />
      <Text
        style={{
          color,
          fontFamily: tokens.fonts.display,
          fontSize: dimensions.word,
          letterSpacing: tracking,
          lineHeight: headingLineHeightFor(dimensions.word, tokens),
        }}
      >
        falc
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
});
