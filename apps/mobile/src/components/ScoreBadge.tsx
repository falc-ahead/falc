import type { JSX } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import type { TranslateResult } from "@falc/core";

import {
  getCardShadow,
  getThemeTokens,
  headingLineHeightFor,
  headingTracking,
  lineHeightFor,
  type AccessibilityPrefs,
  type ThemeTokens,
} from "../theme";

interface ScoreBadgeProps {
  result: TranslateResult;
  prefs: AccessibilityPrefs;
}

interface ScoreStatus {
  label: string;
  bg: string;
  text: string;
}

function scoreStatus(score: number, tokens: ThemeTokens): ScoreStatus {
  if (score >= 85) {
    return {
      label: "Conforme FALC",
      bg: tokens.successBg,
      text: tokens.successText,
    };
  }
  if (score >= 60) {
    return {
      label: "À relire",
      bg: tokens.warnBg,
      text: tokens.warnText,
    };
  }
  return {
    label: "Insuffisant",
    bg: tokens.dangerBg,
    text: tokens.dangerText,
  };
}

/** Visible pill label, aligned with the spoken phrasing. */
function piiPillLabel(count: number): string {
  if (count <= 0) {
    return "Aucune donnée personnelle détectée";
  }
  if (count === 1) {
    return "1 donnée personnelle protégée";
  }
  return `${count} données personnelles protégées`;
}

/** Full spoken phrasing, preserved for screen readers. */
function piiSpokenLabel(count: number): string {
  if (count <= 0) {
    return "Aucune donnée personnelle détectée";
  }
  if (count === 1) {
    return "1 donnée personnelle protégée";
  }
  return `${count} données personnelles protégées`;
}

export function ScoreBadge({
  result,
  prefs,
}: ScoreBadgeProps): JSX.Element {
  const tokens = getThemeTokens(prefs);
  const finalScore = Math.round(result.finalAudit.score);
  const initialScore = Math.round(result.initialAudit.score);
  const status = scoreStatus(finalScore, tokens);
  const piiCount = result.metrics.piiMaskedCount;
  const clampedScore = Math.max(0, Math.min(100, finalScore));

  const scoreSize = tokens.headingFontSize + 14;
  const refinesScore = result.refined && initialScore !== finalScore;
  const refinedLabel = `Score initial : ${initialScore}/100 → après correction automatique : ${finalScore}/100`;

  const spokenLabel = [
    `Qualité FALC : ${finalScore} sur 100. ${status.label}.`,
    refinesScore
      ? `Le premier essai avait ${initialScore} sur 100. Le document a été amélioré automatiquement.`
      : "",
    piiSpokenLabel(piiCount),
  ]
    .filter((part) => part.length > 0)
    .join(" ");

  return (
    <View
      style={[
        styles.card,
        getCardShadow(tokens),
        {
          backgroundColor: tokens.surface,
          borderColor: tokens.border,
          borderWidth: tokens.borderWidth,
        },
      ]}
      accessible
      accessibilityLabel={spokenLabel}
    >
      <View style={styles.headerRow}>
        <Text
          style={[
            styles.label,
            {
              color: tokens.muted,
              fontSize: tokens.smallFontSize,
              letterSpacing: tokens.letterSpacing,
              lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
            },
          ]}
        >
          Qualité FALC
        </Text>

        <View style={[styles.piiPill, { backgroundColor: tokens.successBg }]}>
          <Ionicons
            name="shield-checkmark"
            size={16}
            color={tokens.successText}
          />
          <Text
            style={[
              styles.piiText,
              {
                color: tokens.successText,
                fontSize: Math.max(12, tokens.smallFontSize - 1),
                letterSpacing: tokens.letterSpacing,
                lineHeight: lineHeightFor(
                  Math.max(12, tokens.smallFontSize - 1),
                  tokens,
                ),
              },
            ]}
          >
            {piiPillLabel(piiCount)}
          </Text>
        </View>
      </View>

      <View style={styles.heroRow}>
        <View style={styles.scoreRow}>
          <Text
            style={[
              styles.scoreValue,
              {
                color: tokens.text,
                fontSize: scoreSize,
                fontVariant: ["tabular-nums"],
                letterSpacing: headingTracking(scoreSize, tokens),
                lineHeight: headingLineHeightFor(scoreSize, tokens),
              },
            ]}
          >
            {finalScore}
          </Text>
          <Text
            style={[
              styles.scoreMax,
              {
                color: tokens.muted,
                fontSize: tokens.baseFontSize,
                fontVariant: ["tabular-nums"],
                lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
              },
            ]}
          >
            /100
          </Text>
        </View>

        <View style={[styles.statusPill, { backgroundColor: status.bg }]}>
          <Text
            style={[
              styles.statusText,
              {
                color: status.text,
                fontSize: tokens.smallFontSize,
                letterSpacing: tokens.letterSpacing,
                lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
              },
            ]}
          >
            {status.label}
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.track,
          {
            backgroundColor: tokens.surfaceMuted,
            borderColor: tokens.controlBorder,
          },
        ]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View
          style={[
            styles.fill,
            {
              backgroundColor: status.text,
              width: `${clampedScore}%` as `${number}%`,
            },
          ]}
        />
      </View>

      {refinesScore ? (
        <View
          style={[
            styles.refinedPill,
            {
              backgroundColor: tokens.primarySoft,
              borderColor: tokens.border,
              borderWidth: tokens.borderWidth,
            },
          ]}
        >
          <Ionicons name="sparkles-outline" size={16} color={tokens.primary} />
          <Text
            style={[
              styles.refinedText,
              {
                color: tokens.primary,
                fontSize: tokens.smallFontSize,
                fontVariant: ["tabular-nums"],
                letterSpacing: tokens.letterSpacing,
                lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
              },
            ]}
          >
            {refinedLabel}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  label: {
    fontWeight: "800",
    textAlign: "left",
  },
  piiPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: "100%",
  },
  piiText: {
    flexShrink: 1,
    fontWeight: "700",
    textAlign: "left",
  },
  heroRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  scoreRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 2,
  },
  scoreValue: {
    fontWeight: "800",
    textAlign: "left",
  },
  scoreMax: {
    fontWeight: "700",
    marginBottom: 5,
    textAlign: "left",
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  statusText: {
    fontWeight: "800",
    textAlign: "left",
  },
  track: {
    height: 10,
    borderRadius: 999,
    borderWidth: 1,
    overflow: "hidden",
    width: "100%",
  },
  fill: {
    height: "100%",
    borderRadius: 999,
  },
  refinedPill: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  refinedText: {
    flex: 1,
    flexShrink: 1,
    fontWeight: "700",
    textAlign: "left",
  },
});
