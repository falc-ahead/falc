import type { ComponentProps, JSX, ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import {
  DEFAULT_ACCESSIBILITY_PREFS,
  MIN_TOUCH_TARGET,
  getCardShadow,
  getPillShadow,
  getThemeTokens,
  headingLineHeightFor,
  headingTracking,
  lineHeightFor,
  type AccessibilityPrefs,
  type SpeechRate,
  type TextScale,
  type ThemeTokens,
} from "../theme";
import { PressableScale } from "./PressableScale";

type IoniconName = ComponentProps<typeof Ionicons>["name"];

interface ScaleOption {
  value: TextScale;
  sample: string;
  label: string;
  spokenLabel: string;
  previewSize: number;
}

const SCALE_OPTIONS: ScaleOption[] = [
  {
    value: "normal",
    sample: "A",
    label: "Normal",
    spokenLabel: "Texte normal",
    previewSize: 16,
  },
  {
    value: "large",
    sample: "A+",
    label: "Grand",
    spokenLabel: "Texte grand",
    previewSize: 19,
  },
  {
    value: "xlarge",
    sample: "A++",
    label: "Très grand",
    spokenLabel: "Texte très grand",
    previewSize: 22,
  },
];

interface SpeechOption {
  value: SpeechRate;
  label: string;
  icon: IoniconName;
}

const SPEECH_OPTIONS: SpeechOption[] = [
  { value: "slow", label: "Voix lente", icon: "speedometer-outline" },
  { value: "normal", label: "Voix normale", icon: "volume-medium-outline" },
];

function prefsAreDefault(prefs: AccessibilityPrefs): boolean {
  return (
    prefs.textScale === DEFAULT_ACCESSIBILITY_PREFS.textScale &&
    prefs.highContrast === DEFAULT_ACCESSIBILITY_PREFS.highContrast &&
    prefs.dysMode === DEFAULT_ACCESSIBILITY_PREFS.dysMode &&
    prefs.speechRate === DEFAULT_ACCESSIBILITY_PREFS.speechRate
  );
}

interface PrefSummary {
  display: string;
  spoken: string;
  isCustom: boolean;
}

/** Compact, human summary of every non-default setting. */
function summarizePrefs(prefs: AccessibilityPrefs): PrefSummary {
  const display: string[] = [];
  const spoken: string[] = [];

  if (prefs.textScale === "large") {
    display.push("A+");
    spoken.push("texte grand");
  } else if (prefs.textScale === "xlarge") {
    display.push("A++");
    spoken.push("texte très grand");
  }

  if (prefs.highContrast) {
    display.push("Contraste");
    spoken.push("contraste élevé");
  }

  if (prefs.dysMode) {
    display.push("Dyslexie");
    spoken.push("mode dyslexie");
  }

  if (prefs.speechRate === "slow") {
    display.push("Voix lente");
    spoken.push("voix lente");
  }

  if (display.length === 0) {
    return { display: "Aa", spoken: "", isCustom: false };
  }

  return {
    display: display.join(" · "),
    spoken: spoken.join(", "),
    isCustom: true,
  };
}

function triggerAccessibilityLabel(summary: PrefSummary): string {
  const state = summary.isCustom
    ? `Réglages actifs : ${summary.spoken}`
    : "Réglages par défaut";

  return `Réglages de lecture et d'accessibilité. ${state}.`;
}

interface SettingGroupProps {
  title: string;
  tokens: ThemeTokens;
  children: ReactNode;
}

function SettingGroup({
  title,
  tokens,
  children,
}: SettingGroupProps): JSX.Element {
  return (
    <View style={styles.group}>
      <Text
        accessibilityRole="header"
        style={[
          styles.groupLabel,
          {
            color: tokens.text,
            fontFamily: tokens.fonts.bodySemiBold,
            fontSize: tokens.smallFontSize,
            letterSpacing: tokens.letterSpacing,
            lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
          },
        ]}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

interface ToggleCardProps {
  icon: IoniconName;
  title: string;
  description: string;
  checked: boolean;
  onPress: () => void;
  tokens: ThemeTokens;
}

function ToggleCard({
  icon,
  title,
  description,
  checked,
  onPress,
  tokens,
}: ToggleCardProps): JSX.Element {
  return (
    <PressableScale
      haptic="selection"
      accessibilityRole="switch"
      accessibilityState={{ checked }}
      accessibilityLabel={`${title}. ${description}`}
      accessibilityHint="Active ou désactive ce réglage"
      onPress={onPress}
      style={[
        styles.toggleCard,
        {
          backgroundColor: checked ? tokens.primarySoft : tokens.surfaceSand,
          borderColor: checked ? tokens.primary : tokens.controlBorder,
          borderWidth: tokens.borderWidth,
        },
      ]}
      contentStyle={styles.toggleContent}
    >
      <Ionicons
        name={icon}
        size={22}
        color={checked ? tokens.primary : tokens.muted}
      />

      <View style={styles.toggleBody}>
        <Text
          style={{
            color: tokens.text,
            fontFamily: tokens.fonts.bodySemiBold,
            fontSize: tokens.baseFontSize - 1,
            letterSpacing: tokens.letterSpacing,
            lineHeight: lineHeightFor(tokens.baseFontSize - 1, tokens),
          }}
        >
          {title}
        </Text>
        <Text
          style={{
            color: tokens.muted,
            fontFamily: tokens.fonts.body,
            fontSize: Math.max(12, tokens.smallFontSize - 1),
            letterSpacing: tokens.letterSpacing,
            lineHeight: lineHeightFor(
              Math.max(12, tokens.smallFontSize - 1),
              tokens,
            ),
          }}
        >
          {description}
        </Text>
      </View>

      <View
        style={[
          styles.checkIndicator,
          {
            backgroundColor: checked ? tokens.primary : "transparent",
            borderColor: checked ? tokens.primary : tokens.controlBorder,
          },
        ]}
      >
        {checked ? (
          <Ionicons name="checkmark" size={16} color={tokens.primaryText} />
        ) : null}
      </View>
    </PressableScale>
  );
}

interface ResetButtonProps {
  tokens: ThemeTokens;
  onPress: () => void;
}

function ResetButton({ tokens, onPress }: ResetButtonProps): JSX.Element {
  return (
    <PressableScale
      haptic="selection"
      accessibilityLabel="Réinitialiser les réglages d'accessibilité"
      accessibilityHint="Remet le texte, le contraste, la dyslexie et la voix à leurs valeurs par défaut"
      onPress={onPress}
      style={[
        styles.resetButton,
        { borderColor: tokens.controlBorder, borderWidth: tokens.borderWidth },
      ]}
      contentStyle={styles.resetContent}
    >
      <Ionicons name="refresh-outline" size={16} color={tokens.primary} />
      <Text
        style={{
          color: tokens.text,
          fontFamily: tokens.fonts.bodySemiBold,
          fontSize: tokens.smallFontSize,
          letterSpacing: tokens.letterSpacing,
          lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
        }}
      >
        Réinitialiser
      </Text>
    </PressableScale>
  );
}

export interface AccessibilityTriggerProps {
  prefs: AccessibilityPrefs;
  onPress: () => void;
}

/**
 * Compact header affordance that opens the accessibility settings sheet.
 * A subtle badge summarizes every non-default setting currently active.
 */
export function AccessibilityTrigger({
  prefs,
  onPress,
}: AccessibilityTriggerProps): JSX.Element {
  const tokens = getThemeTokens(prefs);
  const summary = summarizePrefs(prefs);

  return (
    <PressableScale
      haptic="selection"
      accessibilityLabel={triggerAccessibilityLabel(summary)}
      accessibilityHint="Ouvre les réglages de taille, de contraste et de voix"
      onPress={onPress}
      style={[
        styles.trigger,
        getPillShadow(tokens),
        {
          backgroundColor: tokens.surface,
          borderColor: tokens.controlBorder,
          borderWidth: tokens.borderWidth,
        },
      ]}
      contentStyle={styles.triggerContent}
    >
      <Ionicons name="options-outline" size={19} color={tokens.primary} />
      <Text
        style={{
          color: tokens.text,
          fontFamily: tokens.fonts.bodyBold,
          fontSize: tokens.baseFontSize,
          letterSpacing: 0,
          lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
        }}
      >
        Aa
      </Text>

      {summary.isCustom ? (
        <View
          style={[
            styles.triggerBadge,
            { backgroundColor: tokens.primarySoft },
          ]}
        >
          <View
            style={[styles.triggerDot, { backgroundColor: tokens.primary }]}
          />
          <Text
            style={{
              color: tokens.primary,
              flexShrink: 1,
              fontFamily: tokens.fonts.mono,
              fontSize: Math.max(12, tokens.smallFontSize - 2),
              letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 0.2,
              lineHeight: lineHeightFor(
                Math.max(12, tokens.smallFontSize - 2),
                tokens,
              ),
            }}
          >
            {summary.display}
          </Text>
        </View>
      ) : null}
    </PressableScale>
  );
}

export interface AccessibilityBarProps {
  prefs: AccessibilityPrefs;
  onChange: (prefs: AccessibilityPrefs) => void;
  /**
   * Screens embedding the bar inline show the "Confort de lecture" title by
   * default. The settings sheet opts out with `showHeader={false}`
   * because it renders its own title. The outer container keeps
   * `accessibilityLabel="Réglages d'accessibilité"` in both shapes.
   */
  showHeader?: boolean;
}

export function AccessibilityBar({
  prefs,
  onChange,
  showHeader = true,
}: AccessibilityBarProps): JSX.Element {
  const tokens = getThemeTokens(prefs);
  const isDefault = prefsAreDefault(prefs);
  const headerSize = tokens.baseFontSize + 1;

  return (
    <View
      accessibilityLabel="Réglages d'accessibilité"
      style={[
        styles.card,
        getCardShadow(tokens),
        {
          backgroundColor: tokens.surface,
          borderColor: tokens.border,
          borderWidth: tokens.borderWidth,
        },
      ]}
    >
      {showHeader ? (
        <Text
          accessibilityRole="header"
          style={[
            styles.heading,
            {
              color: tokens.text,
              fontFamily: tokens.fonts.display,
              fontSize: headerSize,
              letterSpacing: headingTracking(headerSize, tokens),
              lineHeight: headingLineHeightFor(headerSize, tokens),
            },
          ]}
        >
          Confort de lecture
        </Text>
      ) : null}

      <SettingGroup title="Taille du texte" tokens={tokens}>
        <View
          style={styles.optionRow}
          accessibilityRole="radiogroup"
          accessibilityLabel="Taille du texte"
        >
          {SCALE_OPTIONS.map((option) => {
            const selected = prefs.textScale === option.value;

            return (
              <PressableScale
                key={option.value}
                haptic="selection"
                accessibilityRole="radio"
                accessibilityState={{ selected, checked: selected }}
                accessibilityLabel={option.spokenLabel}
                accessibilityHint="Change la taille de tout le texte de l'application"
                onPress={() => {
                  if (!selected) {
                    onChange({ ...prefs, textScale: option.value });
                  }
                }}
                style={[
                  styles.scaleCard,
                  {
                    backgroundColor: selected ? tokens.primary : tokens.surfaceSand,
                    borderColor: selected ? tokens.primary : tokens.controlBorder,
                    borderWidth: tokens.borderWidth,
                  },
                ]}
                contentStyle={styles.scaleContent}
              >
                <Text
                  style={{
                    color: selected ? tokens.primaryText : tokens.text,
                    fontFamily: tokens.fonts.bodyBold,
                    fontSize: option.previewSize,
                    letterSpacing: tokens.letterSpacing,
                    lineHeight: option.previewSize + 6,
                    textAlign: "center",
                  }}
                >
                  {option.sample}
                </Text>
                <Text
                  style={{
                    color: selected ? tokens.primaryText : tokens.muted,
                    fontFamily: tokens.fonts.bodySemiBold,
                    fontSize: Math.max(12, tokens.smallFontSize - 1),
                    letterSpacing: tokens.letterSpacing,
                    lineHeight: lineHeightFor(
                      Math.max(12, tokens.smallFontSize - 1),
                      tokens,
                    ),
                    textAlign: "center",
                  }}
                >
                  {option.label}
                </Text>
              </PressableScale>
            );
          })}
        </View>
      </SettingGroup>

      <SettingGroup title="Confort visuel" tokens={tokens}>
        <View style={styles.toggleStack}>
          <ToggleCard
            icon="contrast-outline"
            title="Contraste élevé"
            description="Fond noir, texte blanc"
            checked={prefs.highContrast}
            onPress={() =>
              onChange({ ...prefs, highContrast: !prefs.highContrast })
            }
            tokens={tokens}
          />
          <ToggleCard
            icon="text-outline"
            title="Mode dyslexie"
            description="Lettres et lignes espacées"
            checked={prefs.dysMode}
            onPress={() => onChange({ ...prefs, dysMode: !prefs.dysMode })}
            tokens={tokens}
          />
        </View>
      </SettingGroup>

      <SettingGroup title="Vitesse de la voix" tokens={tokens}>
        <View
          style={styles.optionRow}
          accessibilityRole="radiogroup"
          accessibilityLabel="Vitesse de la synthèse vocale"
        >
          {SPEECH_OPTIONS.map((option) => {
            const selected = prefs.speechRate === option.value;

            return (
              <PressableScale
                key={option.value}
                haptic="selection"
                accessibilityRole="radio"
                accessibilityState={{ selected, checked: selected }}
                accessibilityLabel={option.label}
                onPress={() => {
                  if (!selected) {
                    onChange({ ...prefs, speechRate: option.value });
                  }
                }}
                style={[
                  styles.speechCard,
                  {
                    backgroundColor: selected ? tokens.primary : tokens.surfaceSand,
                    borderColor: selected ? tokens.primary : tokens.controlBorder,
                    borderWidth: tokens.borderWidth,
                  },
                ]}
                contentStyle={styles.speechContent}
              >
                <Ionicons
                  name={option.icon}
                  size={20}
                  color={selected ? tokens.primaryText : tokens.primary}
                />
                <Text
                  style={{
                    color: selected ? tokens.primaryText : tokens.text,
                    flexShrink: 1,
                    fontFamily: tokens.fonts.bodySemiBold,
                    fontSize: tokens.smallFontSize,
                    letterSpacing: tokens.letterSpacing,
                    lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
                  }}
                >
                  {option.label}
                </Text>
              </PressableScale>
            );
          })}
        </View>
      </SettingGroup>

      {!isDefault ? (
        <View style={styles.footerRow}>
          <ResetButton
            tokens={tokens}
            onPress={() => onChange({ ...DEFAULT_ACCESSIBILITY_PREFS })}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    padding: 16,
    gap: 18,
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  heading: {
    flexShrink: 1,
    textAlign: "left",
  },
  group: {
    gap: 8,
  },
  groupLabel: {
    textAlign: "left",
  },
  optionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  scaleCard: {
    minHeight: 84,
    flexBasis: 92,
    flexGrow: 1,
    flexShrink: 1,
    borderRadius: 14,
  },
  scaleContent: {
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  toggleStack: {
    gap: 8,
  },
  toggleCard: {
    minHeight: 64,
    borderRadius: 14,
  },
  toggleContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  toggleBody: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  checkIndicator: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  speechCard: {
    minHeight: 56,
    flexBasis: 140,
    flexGrow: 1,
    flexShrink: 1,
    borderRadius: 14,
  },
  speechContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  resetButton: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  resetContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
  },
  trigger: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 999,
    justifyContent: "center",
    maxWidth: "100%",
  },
  triggerContent: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  triggerBadge: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: "100%",
  },
  triggerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
