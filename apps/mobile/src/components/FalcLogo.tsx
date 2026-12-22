import type { JSX } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { G, Path } from "react-native-svg";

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
 * Original folded-corner `F` monogram. Purely decorative: the wordmark or
 * surrounding heading carries its meaning for assistive technology.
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
      <G transform="skewX(-10) translate(11, 0)">
        <Path
          d="M9 5H37.5V15.5H21.5V25.5H38.5L36 35.5H21.5V54H8.5L9 5Z"
          fill={color}
        />
        <Path d="M40.5 5L49.5 14H40.5V5Z" fill={color} />
      </G>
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
