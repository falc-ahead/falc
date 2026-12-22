import type { ComponentProps, JSX } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  type AccessibilityState,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import {
  getCardShadow,
  getPillShadow,
  getThemeTokens,
  LARGE_TOUCH_TARGET,
  lineHeightFor,
  MIN_TOUCH_TARGET,
  type AccessibilityPrefs,
  type ThemeTokens,
} from "../theme";
import { PressableScale, type PressableScaleHaptic } from "./PressableScale";

export interface LucisPillButtonProps {
  variant?: "primary" | "secondary";
  label: string;
  subtitle?: string;
  icon?: ComponentProps<typeof Ionicons>["name"];
  prefs: AccessibilityPrefs;
  disabled?: boolean;
  loading?: boolean;
  haptic?: PressableScaleHaptic;
  tone?: "default" | "warn";
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
  style?: StyleProp<ViewStyle>;
}

interface PrimaryPalette {
  backgroundColor: string;
  borderColor: string;
  labelColor: string;
  subtitleColor: string;
  badgeBackgroundColor: string;
  badgeIconColor: string;
}

function primaryPalette(tokens: ThemeTokens, warn: boolean): PrimaryPalette {
  if (warn) {
    return {
      backgroundColor: tokens.warnBg,
      borderColor: tokens.warnText,
      labelColor: tokens.warnText,
      subtitleColor: tokens.warnText,
      badgeBackgroundColor: tokens.warnText,
      badgeIconColor: tokens.warnBg,
    };
  }
  return {
    backgroundColor: tokens.primary,
    borderColor: tokens.primary,
    labelColor: tokens.primaryText,
    subtitleColor: tokens.primaryText,
    badgeBackgroundColor: tokens.primaryText,
    badgeIconColor: tokens.primary,
  };
}

/**
 * Lucis signature pill call-to-action. Primary pills pair a bold label (and
 * optional mono subtitle) with a circular arrow badge; secondary pills are
 * crisp outlined paper pills with an optional leading icon.
 */
export function LucisPillButton({
  variant = "primary",
  label,
  subtitle,
  icon,
  prefs,
  disabled = false,
  loading = false,
  haptic,
  tone = "default",
  onPress,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  style,
}: LucisPillButtonProps): JSX.Element {
  const tokens = getThemeTokens(prefs);
  const isPrimary = variant === "primary";
  const isWarn = isPrimary && tone === "warn";
  const resolvedDisabled = disabled || loading;
  const minHeight = isPrimary
    ? LARGE_TOUCH_TARGET
    : subtitle
      ? LARGE_TOUCH_TARGET
      : MIN_TOUCH_TARGET;
  const resolvedAccessibilityState: AccessibilityState | undefined =
    accessibilityState || loading
      ? {
          ...accessibilityState,
          ...(loading ? { busy: true } : null),
        }
      : undefined;

  const labelFontSize = tokens.baseFontSize;
  const subtitleFontSize = Math.max(12, tokens.smallFontSize - 2);
  const subtitleTracking = tokens.isDysMode ? tokens.letterSpacing : 0.8;
  const resolvedAccessibilityLabel =
    accessibilityLabel ?? (subtitle ? `${label}. ${subtitle}` : label);

  if (isPrimary) {
    const palette = primaryPalette(tokens, isWarn);
    const badgeSize = subtitle ? 38 : 32;
    const badgeIconSize = subtitle ? 20 : 18;
    const resolvedIcon = icon ?? "arrow-forward";

    return (
      <PressableScale
        accessibilityRole="button"
        haptic={haptic ?? "light"}
        disabled={resolvedDisabled}
        onPress={onPress}
        accessibilityLabel={resolvedAccessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={resolvedAccessibilityState}
        style={[
          styles.pill,
          getPillShadow(tokens),
          {
            minHeight,
            backgroundColor: palette.backgroundColor,
            borderColor: palette.borderColor,
            borderWidth: tokens.borderWidth,
            opacity: disabled && !loading ? 0.55 : 1,
          },
          style,
        ]}
        contentStyle={[
          styles.primaryContent,
          {
            minHeight,
            paddingHorizontal: subtitle ? 18 : 16,
            paddingVertical: subtitle ? 9 : 10,
          },
        ]}
      >
        <View style={styles.primaryTextBlock}>
          <Text
            style={{
              color: palette.labelColor,
              fontFamily: tokens.fonts.bodyBold,
              fontSize: labelFontSize,
              letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 0,
              lineHeight: lineHeightFor(labelFontSize, tokens),
              textAlign: "left",
            }}
          >
            {label}
          </Text>
          {subtitle ? (
            <Text
              style={{
                color: palette.subtitleColor,
                fontFamily: tokens.fonts.mono,
                fontSize: subtitleFontSize,
                letterSpacing: subtitleTracking,
                lineHeight: lineHeightFor(subtitleFontSize, tokens),
                textAlign: "left",
                textTransform: "uppercase",
              }}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        <View
          style={[
            styles.badge,
            {
              width: badgeSize,
              height: badgeSize,
              borderRadius: badgeSize / 2,
              backgroundColor: palette.badgeBackgroundColor,
            },
          ]}
        >
          {loading ? (
            <ActivityIndicator
              size="small"
              color={palette.badgeIconColor}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          ) : (
            <Ionicons
              name={resolvedIcon}
              size={badgeIconSize}
              color={palette.badgeIconColor}
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          )}
        </View>
      </PressableScale>
    );
  }

  return (
    <PressableScale
      accessibilityRole="button"
      haptic={haptic ?? "selection"}
      disabled={resolvedDisabled}
      onPress={onPress}
      accessibilityLabel={resolvedAccessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={resolvedAccessibilityState}
      style={[
        styles.pill,
        getCardShadow(tokens),
        {
          minHeight,
          backgroundColor: tokens.surface,
          borderColor: tokens.controlBorder,
          borderWidth: tokens.borderWidth,
          opacity: disabled && !loading ? 0.55 : 1,
        },
        style,
      ]}
      contentStyle={[
        styles.secondaryContent,
        {
          minHeight,
          paddingHorizontal: 18,
          paddingVertical: subtitle ? 9 : 10,
        },
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={18}
          color={tokens.text}
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      ) : null}

      <View style={styles.secondaryTextBlock}>
        <Text
          style={{
            color: tokens.text,
            fontFamily: tokens.fonts.bodySemiBold,
            fontSize: labelFontSize,
            letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 0,
            lineHeight: lineHeightFor(labelFontSize, tokens),
            textAlign: "center",
            flexShrink: 1,
          }}
        >
          {label}
        </Text>
        {subtitle ? (
          <Text
            style={{
              color: tokens.muted,
              fontFamily: tokens.fonts.mono,
              fontSize: subtitleFontSize,
              letterSpacing: subtitleTracking,
              lineHeight: lineHeightFor(subtitleFontSize, tokens),
              textAlign: "center",
              textTransform: "uppercase",
              flexShrink: 1,
            }}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pill: {
    borderRadius: 999,
    justifyContent: "center",
  },
  primaryContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  primaryTextBlock: {
    flex: 1,
    flexShrink: 1,
  },
  badge: {
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  secondaryContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  secondaryTextBlock: {
    alignItems: "center",
    flexShrink: 1,
    minWidth: 0,
  },
});
