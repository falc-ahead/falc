import { useId, type JSX } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Svg, {
  Circle,
  Defs,
  Path,
  Pattern,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";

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

interface MiniRingProps {
  percent: number;
  color: string;
  trackColor: string;
}

const RING_SIZE = 26;
const RING_STROKE = 3;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/** Decorative 26×26 circular gauge used by the score micro-cards. */
function MiniRing({ percent, color, trackColor }: MiniRingProps): JSX.Element {
  const clamped = Math.max(0, Math.min(100, percent));
  const dashOffset = RING_CIRCUMFERENCE * (1 - clamped / 100);

  return (
    <Svg
      width={RING_SIZE}
      height={RING_SIZE}
      viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
      fill="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Circle
        cx={RING_SIZE / 2}
        cy={RING_SIZE / 2}
        r={RING_RADIUS}
        fill="none"
        stroke={trackColor}
        strokeWidth={RING_STROKE}
      />
      <Circle
        cx={RING_SIZE / 2}
        cy={RING_SIZE / 2}
        r={RING_RADIUS}
        fill="none"
        stroke={color}
        strokeWidth={RING_STROKE}
        strokeLinecap={clamped === 0 ? "butt" : "round"}
        strokeDasharray={[RING_CIRCUMFERENCE, RING_CIRCUMFERENCE]}
        strokeDashoffset={dashOffset}
        transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
      />
    </Svg>
  );
}

interface MiniMetricProps {
  label: string;
  value: string;
  percent: number;
  ringColor: string;
  valueColor: string;
  tokens: ThemeTokens;
}

function MiniMetric({
  label,
  value,
  percent,
  ringColor,
  valueColor,
  tokens,
}: MiniMetricProps): JSX.Element {
  const labelSize = Math.max(11, tokens.smallFontSize - 4);
  const valueSize = tokens.smallFontSize;

  return (
    <View
      style={[
        styles.miniCard,
        {
          backgroundColor: tokens.surface,
          borderColor: tokens.border,
          borderWidth: tokens.borderWidth,
        },
      ]}
    >
      <MiniRing percent={percent} color={ringColor} trackColor={tokens.borderStrong} />
      <View style={styles.miniTextBlock}>
        <Text
          style={{
            color: tokens.muted,
            fontFamily: tokens.fonts.mono,
            fontSize: labelSize,
            letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 0.2,
            lineHeight: lineHeightFor(labelSize, tokens),
            textAlign: "left",
          }}
        >
          {label}
        </Text>
        <Text
          style={{
            color: valueColor,
            fontFamily: tokens.fonts.bodySemiBold,
            fontSize: valueSize,
            fontVariant: ["tabular-nums"],
            letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 0,
            lineHeight: lineHeightFor(valueSize, tokens),
            textAlign: "left",
          }}
        >
          {value}
        </Text>
      </View>
    </View>
  );
}

export function ScoreBadge({
  result,
  prefs,
}: ScoreBadgeProps): JSX.Element {
  const tokens = getThemeTokens(prefs);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const finalScore = Math.round(result.finalAudit.score);
  const initialScore = Math.round(result.initialAudit.score);
  const status = scoreStatus(finalScore, tokens);
  const piiCount = result.metrics.piiMaskedCount;
  const clampedScore = Math.max(0, Math.min(100, finalScore));

  const stats = result.finalAudit.stats;
  const foundTotal = stats.datesFoundInSource + stats.amountsFoundInSource;
  const preservedTotal = stats.datesPreserved + stats.amountsPreserved;
  const datesAmountsPercent =
    foundTotal === 0
      ? 100
      : Math.round((preservedTotal / foundTotal) * 100);
  const piiLeaks = stats.piiLeaks;
  const piiLeakPercent = piiLeaks === 0 ? 100 : 0;

  const scoreSize = tokens.headingFontSize + 20;
  const eyebrowSize = Math.max(11, tokens.smallFontSize - 3);
  const piiTextSize = Math.max(12, tokens.smallFontSize - 1);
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
      <View
        style={[
          styles.auraPanel,
          {
            backgroundColor: tokens.auraEnabled
              ? "#FDFDFC"
              : tokens.surfaceSand,
            borderColor: tokens.border,
            borderWidth: tokens.borderWidth,
          },
        ]}
      >
        {tokens.auraEnabled ? (
          <Svg
            style={StyleSheet.absoluteFill}
            viewBox="0 0 360 120"
            preserveAspectRatio="xMidYMid slice"
            fill="none"
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            <Defs>
              <RadialGradient id={`falcAuraRose-${uid}`} cx="52%" cy="18%" r="46%">
                {[
                  <Stop
                    key="rose-in"
                    offset="0"
                    stopColor="#F776BA"
                    stopOpacity={0.38}
                  />,
                  <Stop
                    key="rose-out"
                    offset="1"
                    stopColor="#F776BA"
                    stopOpacity={0}
                  />,
                ]}
              </RadialGradient>
              <RadialGradient id={`falcAuraPeach-${uid}`} cx="62%" cy="42%" r="44%">
                {[
                  <Stop
                    key="peach-in"
                    offset="0"
                    stopColor="#FDBE94"
                    stopOpacity={0.38}
                  />,
                  <Stop
                    key="peach-out"
                    offset="1"
                    stopColor="#FDBE94"
                    stopOpacity={0}
                  />,
                ]}
              </RadialGradient>
              <RadialGradient id={`falcAuraLavender-${uid}`} cx="54%" cy="66%" r="42%">
                {[
                  <Stop
                    key="lavender-in"
                    offset="0"
                    stopColor="#8F7CF0"
                    stopOpacity={0.38}
                  />,
                  <Stop
                    key="lavender-out"
                    offset="1"
                    stopColor="#8F7CF0"
                    stopOpacity={0}
                  />,
                ]}
              </RadialGradient>
              <RadialGradient id={`falcAuraMint-${uid}`} cx="66%" cy="86%" r="40%">
                {[
                  <Stop
                    key="mint-in"
                    offset="0"
                    stopColor="#A8E6CF"
                    stopOpacity={0.38}
                  />,
                  <Stop
                    key="mint-out"
                    offset="1"
                    stopColor="#A8E6CF"
                    stopOpacity={0}
                  />,
                ]}
              </RadialGradient>
              <Pattern
                id={`falcAuraCrosshair-${uid}`}
                width="22"
                height="22"
                patternUnits="userSpaceOnUse"
              >
                <Path
                  d="M11 8V14M8 11H14"
                  stroke={tokens.text}
                  strokeOpacity={0.08}
                  strokeWidth={1}
                  strokeLinecap="round"
                />
              </Pattern>
            </Defs>

            <Rect
              x="0"
              y="0"
              width="360"
              height="120"
              fill={`url(#falcAuraRose-${uid})`}
            />
            <Rect
              x="0"
              y="0"
              width="360"
              height="120"
              fill={`url(#falcAuraPeach-${uid})`}
            />
            <Rect
              x="0"
              y="0"
              width="360"
              height="120"
              fill={`url(#falcAuraLavender-${uid})`}
            />
            <Rect
              x="0"
              y="0"
              width="360"
              height="120"
              fill={`url(#falcAuraMint-${uid})`}
            />
            <Rect
              x="0"
              y="0"
              width="360"
              height="120"
              fill={`url(#falcAuraCrosshair-${uid})`}
            />
            <Path
              d="M-12 88 C 62 46, 132 104, 218 66 S 318 30, 372 56"
              fill="none"
              stroke={tokens.text}
              strokeOpacity={0.08}
              strokeWidth={1}
              strokeDasharray="1 6"
              strokeLinecap="round"
            />
          </Svg>
        ) : null}

        <View style={styles.headerRow}>
          <Text
            style={{
              color: tokens.text,
              fontFamily: tokens.fonts.mono,
              fontSize: eyebrowSize,
              letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 1.1,
              lineHeight: lineHeightFor(eyebrowSize, tokens),
              textTransform: "uppercase",
              textAlign: "left",
              flexShrink: 1,
            }}
          >
            QUALITÉ FALC · AUDIT LOCAL
          </Text>

          <View
            style={[
              styles.piiPill,
              {
                backgroundColor: tokens.successBg,
                borderColor: tokens.successText,
                borderWidth: tokens.borderWidth,
              },
            ]}
          >
            <Ionicons
              name="shield-checkmark"
              size={16}
              color={tokens.successText}
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
            <Text
              style={[
                styles.piiText,
                {
                  color: tokens.successText,
                  fontFamily: tokens.fonts.bodySemiBold,
                  fontSize: piiTextSize,
                  letterSpacing: tokens.letterSpacing,
                  lineHeight: lineHeightFor(piiTextSize, tokens),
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
                  fontFamily: tokens.fonts.body,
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
                  color: tokens.text,
                  fontFamily: tokens.fonts.bodyMedium,
                  fontSize: tokens.baseFontSize,
                  fontVariant: ["tabular-nums"],
                  lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
                },
              ]}
            >
              /100
            </Text>
          </View>

          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: status.bg,
                borderColor: status.text,
                borderWidth: tokens.borderWidth,
              },
            ]}
          >
            <Text
              style={[
                styles.statusText,
                {
                  color: status.text,
                  fontFamily: tokens.fonts.bodySemiBold,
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
          accessibilityRole="progressbar"
          accessibilityLabel="Score FALC"
          accessibilityValue={{
            min: 0,
            max: 100,
            now: clampedScore,
            text: `${clampedScore} sur 100`,
          }}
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
            <Ionicons
              name="sparkles-outline"
              size={16}
              color={tokens.primary}
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
            <Text
              style={[
                styles.refinedText,
                {
                  color: tokens.primary,
                  fontFamily: tokens.fonts.bodySemiBold,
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

        <View style={styles.miniRow}>
          <MiniMetric
            label="Clarté"
            value={`${finalScore}%`}
            percent={clampedScore}
            ringColor={tokens.primary}
            valueColor={tokens.text}
            tokens={tokens}
          />
          <MiniMetric
            label="Dates / €"
            value={`${datesAmountsPercent}%`}
            percent={datesAmountsPercent}
            ringColor={tokens.primary}
            valueColor={tokens.text}
            tokens={tokens}
          />
          <MiniMetric
            label="Fuite PII"
            value={piiLeaks === 0 ? "0" : String(piiLeaks)}
            percent={piiLeakPercent}
            ringColor={piiLeaks === 0 ? tokens.successText : tokens.dangerText}
            valueColor={piiLeaks === 0 ? tokens.successText : tokens.dangerText}
            tokens={tokens}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    padding: 12,
  },
  auraPanel: {
    borderRadius: 16,
    overflow: "hidden",
    padding: 14,
    gap: 12,
  },
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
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
    textAlign: "left",
  },
  scoreMax: {
    marginBottom: 5,
    textAlign: "left",
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  statusText: {
    textAlign: "left",
  },
  track: {
    height: 6,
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
    textAlign: "left",
  },
  miniRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  miniCard: {
    flexGrow: 1,
    flexBasis: 100,
    minWidth: 100,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  miniTextBlock: {
    flex: 1,
    flexShrink: 1,
  },
});
