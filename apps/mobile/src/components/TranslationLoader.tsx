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
            style={{
              color: tokens.text,
              fontSize: titleSize,
              fontWeight: "800",
              letterSpacing: headingTracking(titleSize, tokens),
              lineHeight: headingLineHeightFor(titleSize, tokens),
            }}
          >
            Traduction en cours…
          </Text>
          {busyLabel.length > 0 ? (
            <Text
              style={{
                color: tokens.muted,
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

          return (
            <View
              key={`${index}-${step}`}
              style={styles.stepRow}
              accessible
              accessibilityRole="text"
              accessibilityLabel={`${statusLabel} : ${step}`}
            >
              <Ionicons
                name={
                  done
                    ? "checkmark-circle"
                    : active
                      ? "radio-button-on"
                      : "ellipse-outline"
                }
                size={18}
                color={
                  done
                    ? tokens.successText
                    : active
                      ? tokens.primary
                      : tokens.muted
                }
                style={styles.stepIcon}
                accessible={false}
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
              <Text
                style={{
                  color: done
                    ? tokens.successText
                    : active
                      ? tokens.text
                      : tokens.muted,
                  flex: 1,
                  flexShrink: 1,
                  fontSize: tokens.smallFontSize,
                  fontWeight: active ? "800" : "600",
                  letterSpacing: tokens.letterSpacing,
                  lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
                }}
              >
                {step}
              </Text>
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
    alignItems: "flex-start",
    gap: 8,
  },
  stepIcon: {
    marginTop: 2,
  },
});
