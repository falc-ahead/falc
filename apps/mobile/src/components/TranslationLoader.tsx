import type { JSX } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import {
  getCardShadow,
  getThemeTokens,
  headingLineHeightFor,
  headingTracking,
  lineHeightFor,
  type AccessibilityPrefs,
} from "../theme";

export interface TranslationLoaderProps {
  steps: string[];
  stepIndex: number;
  busyLabel: string;
  prefs: AccessibilityPrefs;
}

/**
 * Four-step translation pipeline card shared by every translation entry
 * point. The current step is announced politely and the completed steps stay
 * visible so the user always knows what the app is doing.
 */
export function TranslationLoader({
  steps,
  stepIndex,
  busyLabel,
  prefs,
}: TranslationLoaderProps): JSX.Element {
  const tokens = getThemeTokens(prefs);
  const titleSize = tokens.baseFontSize + 2;
  const eyebrowSize = Math.max(12, tokens.smallFontSize - 2);
  const badgeFontSize = Math.max(12, tokens.smallFontSize - 2);
  const stepSummary =
    steps.length > 0
      ? ` Étape ${Math.min(stepIndex + 1, steps.length)} sur ${steps.length}.`
      : "";

  return (
    <View
      style={[
        styles.card,
        getCardShadow(tokens),
        {
          backgroundColor: tokens.surface,
          borderColor: tokens.primary,
          borderWidth: tokens.borderWidth,
        },
      ]}
      accessibilityLiveRegion="polite"
      accessibilityLabel={`Traduction en cours. ${busyLabel}.${stepSummary}`}
    >
      <View style={styles.header}>
        <ActivityIndicator size="small" color={tokens.primary} />

        <View style={styles.headerText}>
          <Text
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={{
              color: tokens.muted,
              fontFamily: tokens.fonts.mono,
              fontSize: eyebrowSize,
              letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 1.1,
              lineHeight: lineHeightFor(eyebrowSize, tokens),
              textAlign: "left",
              textTransform: "uppercase",
            }}
          >
            TRAITEMENT EN COURS
          </Text>
          <Text
            style={{
              color: tokens.text,
              fontFamily: tokens.fonts.display,
              fontSize: titleSize,
              letterSpacing: headingTracking(titleSize, tokens),
              lineHeight: headingLineHeightFor(titleSize, tokens),
              textAlign: "left",
            }}
          >
            Traduction en cours…
          </Text>
          {busyLabel.length > 0 ? (
            <Text
              style={{
                color: tokens.muted,
                fontFamily: tokens.fonts.body,
                fontSize: tokens.smallFontSize,
                letterSpacing: tokens.letterSpacing,
                lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
              }}
            >
              {busyLabel}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.stepList}>
        {steps.map((step, index) => {
          const done = index < stepIndex;
          const active = index === stepIndex;
          const statusLabel = done
            ? "Fait"
            : active
              ? "En cours"
              : "À venir";
          const stepNumber = String(index + 1).padStart(2, "0");

          return (
            <View
              key={`${index}-${step}`}
              style={[
                styles.stepRow,
                {
                  backgroundColor: active
                    ? tokens.surfaceSand
                    : "transparent",
                  borderColor: active ? tokens.border : "transparent",
                  borderWidth: tokens.borderWidth,
                },
              ]}
              accessible
              accessibilityRole="text"
              accessibilityLabel={`${statusLabel} : ${step}`}
            >
              <View
                style={[
                  styles.stepBadge,
                  {
                    backgroundColor: done
                      ? tokens.successBg
                      : active
                        ? tokens.primary
                        : tokens.surfaceSand,
                    borderColor: done
                      ? tokens.successText
                      : active
                        ? tokens.primary
                        : tokens.controlBorder,
                    borderWidth: tokens.borderWidth,
                  },
                ]}
              >
                <Text
                  style={{
                    color: done
                      ? tokens.successText
                      : active
                        ? tokens.primaryText
                        : tokens.muted,
                    fontFamily: tokens.fonts.monoMedium,
                    fontSize: badgeFontSize,
                    fontVariant: ["tabular-nums"],
                    letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 0.4,
                    lineHeight: lineHeightFor(badgeFontSize, tokens),
                    textAlign: "center",
                  }}
                >
                  {stepNumber}
                </Text>
              </View>

              <Text
                style={{
                  color: done
                    ? tokens.successText
                    : active
                      ? tokens.text
                      : tokens.muted,
                  flex: 1,
                  flexShrink: 1,
                  fontFamily: active
                    ? tokens.fonts.bodySemiBold
                    : tokens.fonts.body,
                  fontSize: tokens.smallFontSize,
                  letterSpacing: tokens.letterSpacing,
                  lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
                  textAlign: "left",
                }}
              >
                {step}
              </Text>

              {done ? (
                <Ionicons
                  name="checkmark-circle"
                  size={18}
                  color={tokens.successText}
                  accessible={false}
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                />
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    padding: 16,
    gap: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  headerText: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  stepList: {
    gap: 8,
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  stepBadge: {
    minWidth: 32,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
});
