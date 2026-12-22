import type { ComponentProps, ComponentRef, JSX } from "react";
import { useEffect, useRef, useState } from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type TextStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import type {
  FalcDocument,
  FalcSection,
  TranslateResult,
  UrgencyLevel,
} from "@falc/core";

import { AccessibilityTrigger } from "../components/AccessibilityBar";
import { ActionChecklist } from "../components/ActionChecklist";
import { DecorativeIcon } from "../components/DecorativeIcon";
import { LucisPillButton } from "../components/LucisPillButton";
import { PressableScale } from "../components/PressableScale";
import { ScoreBadge } from "../components/ScoreBadge";
import {
  SegmentedTabs,
  type SegmentedTabItem,
} from "../components/SegmentedTabs";
import {
  LARGE_TOUCH_TARGET,
  MIN_TOUCH_TARGET,
  getCardShadow,
  getPillShadow,
  getThemeTokens,
  headingLineHeightFor,
  headingTracking,
  lineHeightFor,
  type AccessibilityPrefs,
  type ThemeTokens,
} from "../theme";
import { EASE_OUT_BEZIER, MOTION_DURATIONS } from "../utils/motion-math";
import { exportFalcPdf } from "../utils/pdf";
import { speakFalcText, stopSpeech } from "../utils/speech";

export interface ResultScreenProps {
  result: TranslateResult;
  prefs: AccessibilityPrefs;
  onPrefsChange: (prefs: AccessibilityPrefs) => void;
  onNewLetter: () => void;
  onOpenAccessibility: () => void;
}

type TabKey = "essentiel" | "actions" | "mots" | "original";

const TABS: { key: TabKey; label: string }[] = [
  { key: "essentiel", label: "Essentiel" },
  { key: "actions", label: "À faire" },
  { key: "mots", label: "Mots" },
  { key: "original", label: "Original" },
];

type IoniconName = ComponentProps<typeof Ionicons>["name"];

function urgencyInfo(
  urgency: UrgencyLevel,
  tokens: ThemeTokens,
): { icon: IoniconName; label: string; bg: string; text: string } {
  switch (urgency) {
    case "haute":
      return {
        icon: "alert-circle",
        label: "Urgent",
        bg: tokens.dangerBg,
        text: tokens.dangerText,
      };
    case "moyenne":
      return {
        icon: "time-outline",
        label: "À faire bientôt",
        bg: tokens.warnBg,
        text: tokens.warnText,
      };
    default:
      return {
        icon: "information-circle-outline",
        label: "Pour information",
        bg: tokens.successBg,
        text: tokens.successText,
      };
  }
}

function buildSpeechText(document: FalcDocument): string {
  const parts: string[] = [document.title, document.sender, ...document.summary];

  for (const section of document.sections) {
    parts.push(section.heading, ...section.lines);
  }

  if (document.actions.length > 0) {
    parts.push("À faire");
    for (const action of document.actions) {
      parts.push(action.label);
      if (action.deadline !== null) {
        parts.push(`Échéance : ${action.deadline}`);
      }
      if (action.contact !== null) {
        parts.push(`Contact : ${action.contact}`);
      }
    }
  }

  parts.push(document.disclaimer);
  return parts.join("\n");
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.trim();
  }

  return "L'export du PDF a échoué. Veuillez réessayer.";
}

export function ResultScreen({
  result,
  prefs,
  onPrefsChange,
  onNewLetter,
  onOpenAccessibility,
}: ResultScreenProps): JSX.Element {
  const tokens = getThemeTokens(prefs);
  const document = result.document;
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const reducedMotion = useReducedMotion();
  const [tab, setTab] = useState<TabKey>("essentiel");
  const [speaking, setSpeaking] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [checkedActionIds, setCheckedActionIds] = useState<ReadonlySet<string>>(
    () => new Set<string>(),
  );

  // Two restrained containers: the lead (header + score) arrives first, the
  // supporting body follows 55ms later. Nothing blocks touches and no card,
  // row or tab is staggered individually.
  const leadOpacity = useSharedValue(0);
  const leadTranslate = useSharedValue(reducedMotion ? 0 : 8);
  const supportOpacity = useSharedValue(0);
  const supportTranslate = useSharedValue(reducedMotion ? 0 : 6);
  const hasEnteredRef = useRef(false);

  const urgency = urgencyInfo(document.urgency, tokens);
  const titleSize = tokens.headingFontSize + 10;
  const monoLabelSize = Math.max(12, tokens.smallFontSize - 1);
  const monoEyebrowSize = Math.max(12, tokens.smallFontSize - 2);
  const originalTextSize = Math.max(12, tokens.baseFontSize - 2);

  const bodyText: TextStyle = {
    color: tokens.text,
    fontFamily: tokens.fonts.body,
    fontSize: tokens.baseFontSize,
    letterSpacing: tokens.letterSpacing,
    lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
    textAlign: "left",
  };
  const smallMuted: TextStyle = {
    color: tokens.muted,
    fontFamily: tokens.fonts.body,
    fontSize: tokens.smallFontSize,
    letterSpacing: tokens.letterSpacing,
    lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
    textAlign: "left",
  };
  const cardStyle = {
    backgroundColor: tokens.surface,
    borderColor: tokens.border,
    borderWidth: tokens.borderWidth,
  };
  const sectionHeadingStyle = {
    color: tokens.text,
    fontFamily: tokens.fonts.display,
    fontSize: tokens.headingFontSize,
    letterSpacing: headingTracking(tokens.headingFontSize, tokens),
    lineHeight: headingLineHeightFor(tokens.headingFontSize, tokens),
    textAlign: "left" as const,
  };

  const tabItems: SegmentedTabItem<TabKey>[] = TABS.map((item) => {
    if (item.key === "actions") {
      return {
        ...item,
        badge:
          document.actions.length > 0
            ? String(document.actions.length)
            : undefined,
      };
    }
    if (item.key === "mots") {
      return {
        ...item,
        badge:
          document.glossary.length > 0
            ? String(document.glossary.length)
            : undefined,
      };
    }
    return { ...item };
  });

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  useEffect(() => {
    // Entrance runs once per mounted letter; changing contrast or dyslexie
    // preferences must never replay the fade.
    if (hasEnteredRef.current) {
      return;
    }
    hasEnteredRef.current = true;

    const easing = Easing.bezier(...EASE_OUT_BEZIER);
    const leadDuration = reducedMotion ? 180 : MOTION_DURATIONS.enter;

    leadOpacity.set(
      withTiming(1, {
        duration: leadDuration,
        easing,
        reduceMotion: ReduceMotion.Never,
      }),
    );

    if (reducedMotion) {
      leadTranslate.set(0);
      supportTranslate.set(0);
      supportOpacity.set(
        withTiming(1, {
          duration: 180,
          easing,
          reduceMotion: ReduceMotion.Never,
        }),
      );
      return;
    }

    leadTranslate.set(
      withTiming(0, {
        duration: MOTION_DURATIONS.enter,
        easing,
        reduceMotion: ReduceMotion.Never,
      }),
    );
    supportOpacity.set(
      withDelay(
        55,
        withTiming(1, {
          duration: 220,
          easing,
          reduceMotion: ReduceMotion.Never,
        }),
      ),
    );
    supportTranslate.set(
      withDelay(
        55,
        withTiming(0, {
          duration: 220,
          easing,
          reduceMotion: ReduceMotion.Never,
        }),
      ),
    );
  }, [
    leadOpacity,
    leadTranslate,
    reducedMotion,
    supportOpacity,
    supportTranslate,
  ]);

  const leadStyle = useAnimatedStyle(() => ({
    opacity: leadOpacity.get(),
    transform: [{ translateY: leadTranslate.get() }],
  }));

  const supportStyle = useAnimatedStyle(() => ({
    opacity: supportOpacity.get(),
    transform: [{ translateY: supportTranslate.get() }],
  }));

  function handleBack(): void {
    stopSpeech();
    setSpeaking(false);
    onNewLetter();
  }

  function startSpeech(text: string): void {
    stopSpeech();
    setSpeaking(true);
    speakFalcText(text, prefs.speechRate, () => {
      setSpeaking(false);
    });
  }

  function handleListenToggle(): void {
    if (speaking) {
      stopSpeech();
      setSpeaking(false);
      return;
    }

    startSpeech(buildSpeechText(document));
  }

  function speakSection(section: FalcSection): void {
    startSpeech([section.heading, ...section.lines].join("\n"));
  }

  function toggleSpeechRate(): void {
    onPrefsChange({
      ...prefs,
      speechRate: prefs.speechRate === "slow" ? "normal" : "slow",
    });
  }

  function selectTab(nextTab: TabKey): void {
    // Panels swap instantly; only the segmented indicator moves.
    setTab(nextTab);
    scrollRef.current?.scrollTo({ y: 0, animated: !reducedMotion });
  }

  async function handleExport(): Promise<void> {
    if (exporting) {
      return;
    }

    setExporting(true);
    setExportError(null);

    try {
      await exportFalcPdf(result);
    } catch (error) {
      setExportError(errorMessage(error));
    } finally {
      setExporting(false);
    }
  }

  function renderEssentiel(): JSX.Element {
    return (
      <View style={styles.tabContent}>
        <View style={[styles.card, getCardShadow(tokens), cardStyle]}>
          <Text accessibilityRole="header" style={sectionHeadingStyle}>
            En résumé
          </Text>
          {document.summary.map((line, index) => (
            <Text key={`summary-${index}`} style={[styles.bulletLine, bodyText]}>
              • {line}
            </Text>
          ))}
        </View>

        {document.sections.map((section, sectionIndex) => (
          <View
            key={`section-${sectionIndex}-${section.heading}`}
            style={[styles.card, getCardShadow(tokens), cardStyle]}
          >
            <View style={styles.sectionHeader}>
              <Text
                accessibilityRole="header"
                style={[styles.sectionTitle, sectionHeadingStyle]}
              >
                {section.icon.length > 0 ? `${section.icon} ` : ""}
                {section.heading}
              </Text>

              <PressableScale
                haptic="selection"
                accessibilityLabel={`Écouter la section ${section.heading}`}
                accessibilityHint="Lit cette section à voix haute en français"
                onPress={() => speakSection(section)}
                style={[
                  styles.sectionListenButton,
                  {
                    backgroundColor: tokens.bg,
                    borderColor: tokens.controlBorder,
                    borderWidth: tokens.borderWidth,
                  },
                ]}
                contentStyle={styles.sectionListenContent}
              >
                <DecorativeIcon
                  name="volume-medium-outline"
                  size={16}
                  color={tokens.primary}
                />
                <Text
                  style={{
                    // Ink on paper: 17.03:1 in the light palette, 21.00:1 in
                    // high contrast (AAA).
                    color: tokens.text,
                    fontFamily: tokens.fonts.monoMedium,
                    fontSize: monoLabelSize,
                    letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 0.5,
                    lineHeight: lineHeightFor(monoLabelSize, tokens),
                    textAlign: "left",
                  }}
                >
                  Écouter
                </Text>
              </PressableScale>
            </View>

            {section.lines.map((line, lineIndex) => (
              <Text
                key={`line-${sectionIndex}-${lineIndex}`}
                style={[styles.bulletLine, bodyText]}
              >
                • {line}
              </Text>
            ))}
          </View>
        ))}
      </View>
    );
  }

  function renderActions(): JSX.Element {
    return (
      <View style={styles.tabContent}>
        <Text style={[styles.panelIntro, smallMuted]}>
          Cochez chaque démarche quand elle est faite. Votre progression reste
          sur cet écran et n'est jamais enregistrée.
        </Text>
        <ActionChecklist
          actions={document.actions}
          prefs={prefs}
          checkedIds={checkedActionIds}
          onCheckedIdsChange={setCheckedActionIds}
        />
      </View>
    );
  }

  function renderGlossary(): JSX.Element {
    if (document.glossary.length === 0) {
      return (
        <View style={[styles.card, getCardShadow(tokens), cardStyle]}>
          <Text style={bodyText}>
            Aucun mot difficile à expliquer dans ce courrier.
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.tabContent}>
        <Text style={[styles.panelIntro, smallMuted]}>
          Les mots compliqués du courrier, expliqués simplement.
        </Text>

        <View style={[styles.glossaryCard, getCardShadow(tokens), cardStyle]}>
          {document.glossary.map((entry, index) => {
            const number = String(index + 1).padStart(2, "0");
            const isLast = index === document.glossary.length - 1;

            return (
              <View
                key={`glossary-${index}-${entry.term}`}
                style={[
                  styles.glossaryRow,
                  isLast
                    ? null
                    : {
                        borderBottomColor: tokens.border,
                        borderBottomWidth: tokens.borderWidth,
                      },
                ]}
              >
                <Text
                  style={{
                    color: tokens.muted,
                    fontFamily: tokens.fonts.monoMedium,
                    fontSize: monoEyebrowSize,
                    letterSpacing: tokens.isDysMode
                      ? tokens.letterSpacing
                      : 0.8,
                    lineHeight: lineHeightFor(monoEyebrowSize, tokens),
                    minWidth: 26,
                    textAlign: "left",
                  }}
                >
                  {number}
                </Text>

                <View style={styles.glossaryBody}>
                  <Text accessibilityRole="header" style={sectionHeadingStyle}>
                    {entry.term}
                  </Text>
                  <Text style={[styles.glossaryExplanation, bodyText]}>
                    {entry.simpleExplanation}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>
    );
  }

  function renderOriginal(): JSX.Element {
    return (
      <View style={styles.tabContent}>
        <View
          style={[
            styles.originalCard,
            getCardShadow(tokens),
            {
              backgroundColor: tokens.surfaceSand,
              borderColor: tokens.border,
              borderWidth: tokens.borderWidth,
            },
          ]}
        >
          <Text
            style={{
              color: tokens.muted,
              fontFamily: tokens.fonts.monoMedium,
              fontSize: monoEyebrowSize,
              letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 1.1,
              lineHeight: lineHeightFor(monoEyebrowSize, tokens),
              textAlign: "left",
              textTransform: "uppercase",
            }}
          >
            Texte original · pour comparer
          </Text>

          <Text
            selectable
            style={{
              color: tokens.text,
              fontFamily: tokens.fonts.mono,
              fontSize: originalTextSize,
              letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 0,
              lineHeight: lineHeightFor(originalTextSize, tokens),
              textAlign: "left",
            }}
          >
            {result.sourceText}
          </Text>

          <Text style={smallMuted}>
            Texte du courrier original, pour comparer. Il n'est jamais
            enregistré.
          </Text>
        </View>
      </View>
    );
  }

  function renderActiveTab(): JSX.Element {
    switch (tab) {
      case "actions":
        return renderActions();
      case "mots":
        return renderGlossary();
      case "original":
        return renderOriginal();
      default:
        return renderEssentiel();
    }
  }

  return (
    <ScrollView
      ref={scrollRef}
      style={[styles.screen, { backgroundColor: tokens.bg }]}
      contentContainerStyle={styles.content}
    >
      <View
        style={[
          styles.topBarPill,
          getPillShadow(tokens),
          {
            backgroundColor: tokens.surface,
            borderColor: tokens.border,
            borderWidth: tokens.borderWidth,
          },
        ]}
      >
        <PressableScale
          haptic="light"
          accessibilityLabel="Nouveau courrier"
          accessibilityHint="Revient à l'écran d'accueil pour un autre document"
          onPress={handleBack}
          style={[
            styles.backPill,
            {
              backgroundColor: tokens.bg,
              borderColor: tokens.controlBorder,
              borderWidth: tokens.borderWidth,
            },
          ]}
          contentStyle={styles.backPillContent}
        >
          <Text
            style={{
              color: tokens.text,
              fontFamily: tokens.fonts.bodySemiBold,
              fontSize: tokens.smallFontSize,
              letterSpacing: tokens.letterSpacing,
              lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
              textAlign: "left",
            }}
          >
            ← Nouveau
          </Text>
        </PressableScale>

        <AccessibilityTrigger prefs={prefs} onPress={onOpenAccessibility} />
      </View>

      <Animated.View style={[styles.leadContainer, leadStyle]}>
        <View style={styles.header}>
          <View style={styles.badgeRow}>
            <View
              style={[
                styles.pill,
                {
                  backgroundColor: urgency.bg,
                  borderColor: urgency.text,
                  borderWidth: tokens.borderWidth,
                },
              ]}
            >
              <DecorativeIcon
                name={urgency.icon}
                size={15}
                color={urgency.text}
              />
              <Text
                style={{
                  color: urgency.text,
                  fontFamily: tokens.fonts.monoMedium,
                  fontSize: monoEyebrowSize,
                  letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 0.6,
                  lineHeight: lineHeightFor(monoEyebrowSize, tokens),
                  textAlign: "left",
                }}
              >
                {urgency.label}
              </Text>
            </View>

            <View
              style={[
                styles.pill,
                {
                  backgroundColor: tokens.successBg,
                  borderColor: tokens.successText,
                  borderWidth: tokens.borderWidth,
                },
              ]}
            >
              <DecorativeIcon
                name="lock-closed-outline"
                size={15}
                color={tokens.successText}
              />
              <Text
                style={{
                  color: tokens.successText,
                  fontFamily: tokens.fonts.monoMedium,
                  fontSize: monoEyebrowSize,
                  letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 0.6,
                  lineHeight: lineHeightFor(monoEyebrowSize, tokens),
                  textAlign: "left",
                }}
              >
                0 donnée stockée
              </Text>
            </View>
          </View>

          <Text
            accessibilityRole="header"
            style={{
              color: tokens.text,
              fontFamily: tokens.fonts.display,
              fontSize: titleSize,
              letterSpacing: headingTracking(titleSize, tokens),
              lineHeight: headingLineHeightFor(titleSize, tokens),
              textAlign: "left",
            }}
          >
            {document.title}
          </Text>
          <Text
            style={{
              color: tokens.muted,
              fontFamily: tokens.fonts.bodyMedium,
              fontSize: tokens.baseFontSize,
              letterSpacing: tokens.letterSpacing,
              lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
              textAlign: "left",
            }}
          >
            {document.sender}
          </Text>
        </View>

        <ScoreBadge result={result} prefs={prefs} />
      </Animated.View>

      <Animated.View style={[styles.supportContainer, supportStyle]}>
        <View style={styles.audioBlock}>
          <View style={styles.audioRow}>
            <LucisPillButton
              variant="primary"
              tone={speaking ? "warn" : "default"}
              label={speaking ? "Arrêter la lecture" : "Tout écouter"}
              icon={speaking ? "stop" : "volume-high-outline"}
              prefs={prefs}
              haptic="light"
              onPress={handleListenToggle}
              accessibilityLabel={
                speaking ? "Arrêter la lecture vocale" : "Tout écouter"
              }
              accessibilityHint="Lit le courrier à voix haute en français"
              style={styles.listenButton}
            />

            <PressableScale
              haptic="selection"
              accessibilityLabel={
                prefs.speechRate === "slow"
                  ? "Voix lente. Appuyez pour passer à la voix normale."
                  : "Voix normale. Appuyez pour passer à la voix lente."
              }
              accessibilityHint="Change la vitesse de la synthèse vocale"
              onPress={toggleSpeechRate}
              style={[
                styles.rateChip,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.controlBorder,
                  borderWidth: tokens.borderWidth,
                },
              ]}
              contentStyle={styles.rateChipContent}
            >
              <DecorativeIcon
                name="speedometer-outline"
                size={18}
                color={tokens.primary}
              />
              <Text
                style={{
                  color: tokens.text,
                  flexShrink: 1,
                  fontFamily: tokens.fonts.monoMedium,
                  fontSize: monoLabelSize,
                  letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 0.4,
                  lineHeight: lineHeightFor(monoLabelSize, tokens),
                  textAlign: "left",
                }}
              >
                {prefs.speechRate === "slow" ? "Voix lente" : "Voix normale"}
              </Text>
            </PressableScale>
          </View>

          <Text style={smallMuted}>
            Voix française, lue à haute voix. Le temps de lecture reste sous
            votre contrôle.
          </Text>
        </View>

        <SegmentedTabs
          items={tabItems}
          value={tab}
          onChange={selectTab}
          prefs={prefs}
          accessibilityLabel="Sections du courrier FALC"
        />

        <View
          style={styles.tabPanel}
          accessibilityLabel={`${TABS.find((item) => item.key === tab)?.label ?? ""}`}
        >
          {renderActiveTab()}
        </View>

        {exportError !== null ? (
          <View
            style={[
              styles.errorCard,
              getCardShadow(tokens),
              {
                backgroundColor: tokens.dangerBg,
                borderColor: tokens.dangerText,
                borderWidth: tokens.borderWidth,
              },
            ]}
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
          >
            <View style={styles.errorRow}>
              <DecorativeIcon
                name="alert-circle"
                size={20}
                color={tokens.dangerText}
              />
              <Text
                style={{
                  color: tokens.dangerText,
                  flexShrink: 1,
                  fontFamily: tokens.fonts.bodySemiBold,
                  fontSize: tokens.baseFontSize,
                  letterSpacing: tokens.letterSpacing,
                  lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
                  textAlign: "left",
                }}
              >
                {exportError}
              </Text>
            </View>
            <PressableScale
              haptic="selection"
              accessibilityLabel="Fermer le message d'erreur"
              onPress={() => setExportError(null)}
              style={[
                styles.errorDismiss,
                {
                  borderColor: tokens.dangerText,
                  borderWidth: tokens.borderWidth,
                },
              ]}
              contentStyle={styles.errorDismissContent}
            >
              <Text
                style={{
                  color: tokens.dangerText,
                  fontFamily: tokens.fonts.bodyBold,
                  fontSize: tokens.smallFontSize,
                  letterSpacing: tokens.letterSpacing,
                  lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
                }}
              >
                Fermer
              </Text>
            </PressableScale>
          </View>
        ) : null}

        <View style={styles.finalActions}>
          <LucisPillButton
            variant="primary"
            label={exporting ? "Préparation du PDF…" : "Exporter en PDF"}
            subtitle={
              exporting ? "Un instant…" : "Imprimable et partageable"
            }
            loading={exporting}
            icon={Platform.OS === "web" ? "share-outline" : "print-outline"}
            prefs={prefs}
            disabled={exporting}
            haptic="light"
            onPress={() => {
              void handleExport();
            }}
            accessibilityLabel="Exporter en PDF imprimable"
            accessibilityState={{ disabled: exporting, busy: exporting }}
          />

          <LucisPillButton
            variant="secondary"
            label="← Nouveau courrier"
            prefs={prefs}
            haptic="selection"
            onPress={handleBack}
            accessibilityLabel="Nouveau courrier"
            accessibilityHint="Revient à l'écran d'accueil pour un autre document"
          />
        </View>

        <View
          style={[
            styles.disclaimerCard,
            {
              backgroundColor: tokens.surfaceSand,
              borderColor: tokens.border,
              borderWidth: tokens.borderWidth,
            },
          ]}
        >
          <View style={styles.disclaimerHeader}>
            <DecorativeIcon
              name="information-circle-outline"
              size={18}
              color={tokens.muted}
            />
            <Text style={[styles.disclaimerText, smallMuted, styles.flexText]}>
              {document.disclaimer}
            </Text>
          </View>
          <Text style={[styles.disclaimerText, smallMuted]}>
            FALC ne stocke aucun document : tout vit uniquement dans la mémoire
            de l'appareil, le temps de votre visite.
          </Text>
        </View>
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 48,
    gap: 20,
    maxWidth: 860,
    width: "100%",
    alignSelf: "center",
  },
  topBarPill: {
    minHeight: LARGE_TOUCH_TARGET,
    borderRadius: 999,
    padding: 8,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  backPill: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 999,
    justifyContent: "center",
  },
  backPillContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  leadContainer: {
    gap: 14,
  },
  supportContainer: {
    gap: 20,
  },
  header: {
    gap: 6,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 4,
  },
  pill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  audioBlock: {
    gap: 8,
  },
  audioRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "stretch",
    gap: 10,
  },
  listenButton: {
    flexBasis: 200,
    flexGrow: 1,
    flexShrink: 1,
  },
  rateChip: {
    minHeight: LARGE_TOUCH_TARGET,
    flexShrink: 0,
    borderRadius: 999,
    justifyContent: "center",
  },
  rateChipContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  tabPanel: {
    gap: 12,
  },
  tabContent: {
    gap: 12,
  },
  card: {
    borderRadius: 18,
    padding: 18,
    gap: 10,
  },
  sectionHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  sectionTitle: {
    flexShrink: 1,
  },
  sectionListenButton: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 999,
    justifyContent: "center",
  },
  sectionListenContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  bulletLine: {
    flexShrink: 1,
  },
  panelIntro: {
    textAlign: "left",
  },
  glossaryCard: {
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  glossaryRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 14,
  },
  glossaryBody: {
    flex: 1,
    flexShrink: 1,
    gap: 4,
  },
  glossaryExplanation: {
    flexShrink: 1,
  },
  originalCard: {
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  errorCard: {
    borderRadius: 18,
    padding: 14,
    gap: 10,
  },
  errorRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  errorDismiss: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 999,
    alignSelf: "flex-start",
    justifyContent: "center",
  },
  errorDismissContent: {
    paddingHorizontal: 14,
  },
  finalActions: {
    gap: 10,
  },
  disclaimerCard: {
    borderRadius: 18,
    padding: 16,
    gap: 8,
  },
  disclaimerHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  disclaimerText: {
    textAlign: "left",
  },
  flexText: {
    flex: 1,
    flexShrink: 1,
  },
});
