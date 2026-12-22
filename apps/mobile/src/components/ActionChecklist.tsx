import type { ComponentProps, JSX } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import type { FalcAction } from "@falc/core";

import {
  CHECKBOX_TOUCH_TARGET,
  MIN_TOUCH_TARGET,
  getCardShadow,
  getThemeTokens,
  lineHeightFor,
  type AccessibilityPrefs,
  type ThemeTokens,
} from "../theme";
import { triggerSuccessHaptic } from "../utils/haptics";
import { EASE_OUT_BEZIER, MOTION_DURATIONS } from "../utils/motion-math";
import { PressableScale } from "./PressableScale";

type IoniconName = ComponentProps<typeof Ionicons>["name"];

interface ActionChecklistProps {
  actions: FalcAction[];
  prefs: AccessibilityPrefs;
  /**
   * Optional controlled checked set. When provided together with
   * `onCheckedIdsChange`, the parent owns the checklist state, which lets a
   * screen keep progress while switching tabs without remounting the list.
   * Uncontrolled callers keep the existing `<ActionChecklist actions prefs />`
   * usage: local state + signature-aware reset are handled internally.
   */
  checkedIds?: ReadonlySet<string>;
  onCheckedIdsChange?: (next: ReadonlySet<string>) => void;
}

interface ChecklistState {
  signature: string;
  checkedIds: ReadonlySet<string>;
}

interface AnimatedCheckboxProps {
  checked: boolean;
  tokens: ThemeTokens;
}

/**
 * 32x32 square checkbox whose inner checkmark fades and settles (0.92 -> 1)
 * when the row is checked. Only opacity moves under reduced motion.
 */
function AnimatedCheckbox({
  checked,
  tokens,
}: AnimatedCheckboxProps): JSX.Element {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(checked ? 1 : 0);

  useEffect(() => {
    const target = checked ? 1 : 0;

    if (reducedMotion) {
      cancelAnimation(progress);
      progress.set(target);
      return;
    }

    progress.set(
      withTiming(target, {
        duration: MOTION_DURATIONS.chip,
        easing: Easing.bezier(...EASE_OUT_BEZIER),
      }),
    );
  }, [checked, progress, reducedMotion]);

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ scale: reducedMotion ? 1 : 0.92 + progress.get() * 0.08 }],
  }));

  return (
    <View
      style={[
        styles.checkbox,
        {
          backgroundColor: checked ? tokens.successText : tokens.bg,
          borderColor: checked ? tokens.successText : tokens.controlBorder,
        },
      ]}
    >
      <Animated.View style={indicatorStyle}>
        <Ionicons
          name="checkmark"
          size={20}
          color={tokens.primaryText}
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      </Animated.View>
    </View>
  );
}

interface ProgressBarProps {
  progress: number;
  allDone: boolean;
  total: number;
  checkedCount: number;
  tokens: ThemeTokens;
}

function ProgressBar({
  progress,
  allDone,
  total,
  checkedCount,
  tokens,
}: ProgressBarProps): JSX.Element {
  const reducedMotion = useReducedMotion();
  const trackWidth = useSharedValue(0);
  const animatedProgress = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(animatedProgress);
      animatedProgress.set(progress);
      return;
    }

    animatedProgress.set(
      withTiming(progress, {
        duration: MOTION_DURATIONS.progress,
        easing: Easing.bezier(...EASE_OUT_BEZIER),
      }),
    );
  }, [animatedProgress, progress, reducedMotion]);

  const fillStyle = useAnimatedStyle(() => ({
    width: animatedProgress.get() * trackWidth.get(),
  }));

  function handleLayout(event: LayoutChangeEvent): void {
    trackWidth.set(event.nativeEvent.layout.width);
  }

  return (
    <View
      style={[
        styles.track,
        {
          backgroundColor: tokens.surfaceMuted,
          borderColor: tokens.controlBorder,
        },
      ]}
      onLayout={handleLayout}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: total, now: checkedCount }}
      accessibilityLabel={
        total > 1
          ? `${checkedCount} / ${total} démarches terminées`
          : `${checkedCount} / 1 démarche terminée`
      }
    >
      <Animated.View
        style={[
          styles.fill,
          {
            backgroundColor: allDone ? tokens.successText : tokens.primary,
          },
          fillStyle,
        ]}
      />
    </View>
  );
}

interface CompletionBannerProps {
  tokens: ThemeTokens;
}

function CompletionBanner({ tokens }: CompletionBannerProps): JSX.Element {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(
      withTiming(1, {
        duration: MOTION_DURATIONS.tab,
        easing: Easing.bezier(...EASE_OUT_BEZIER),
      }),
    );
  }, [progress]);

  const bannerStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ scale: reducedMotion ? 1 : 0.96 + progress.get() * 0.04 }],
  }));

  return (
    <Animated.View
      style={[
        styles.doneBanner,
        { backgroundColor: tokens.successBg },
        bannerStyle,
      ]}
      accessibilityLiveRegion="polite"
    >
      <Ionicons
        name="checkmark-circle"
        size={20}
        color={tokens.successText}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <Text
        style={[
          styles.doneText,
          {
            color: tokens.successText,
            fontFamily: tokens.fonts.bodySemiBold,
            fontSize: tokens.smallFontSize,
            letterSpacing: tokens.letterSpacing,
            lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
          },
        ]}
      >
        Bravo, toutes les démarches sont cochées.
      </Text>
    </Animated.View>
  );
}

interface MetaLineProps {
  icon: IoniconName;
  text: string;
  color: string;
  tokens: ThemeTokens;
}

function MetaLine({ icon, text, color, tokens }: MetaLineProps): JSX.Element {
  return (
    <View style={styles.metaRow}>
      <Ionicons
        name={icon}
        size={Math.max(14, tokens.smallFontSize - 1)}
        color={color}
        style={styles.metaIcon}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <Text
        style={{
          color,
          flex: 1,
          flexShrink: 1,
          fontFamily: tokens.fonts.mono,
          fontSize: Math.max(12, tokens.smallFontSize - 1),
          letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 0.2,
          lineHeight: lineHeightFor(
            Math.max(12, tokens.smallFontSize - 1),
            tokens,
          ),
        }}
      >
        {text}
      </Text>
    </View>
  );
}

export function ActionChecklist({
  actions,
  prefs,
  checkedIds: controlledCheckedIds,
  onCheckedIdsChange,
}: ActionChecklistProps): JSX.Element {
  const tokens = getThemeTokens(prefs);
  const isControlled = controlledCheckedIds !== undefined;

  // Positional core ids (`action-1`, ...) are reused across letters, so the
  // component scopes its state to the current (id + label) signature. Without
  // this, letter A's checks would render on letter B and could even fire the
  // completion haptic for a completion the user never performed.
  const actionSignature = useMemo(
    () =>
      actions
        .map((action) => `${action.id}\u0000${action.label}`)
        .join("\u0001"),
    [actions],
  );

  const [internalState, setInternalState] = useState<ChecklistState>(() => ({
    signature: actionSignature,
    checkedIds: new Set<string>(),
  }));

  // Adjust state during render (React's documented "reset derived state"
  // pattern) so a changed action list never paints stale checks, not even for
  // one frame.
  let internalCheckedIds = internalState.checkedIds;
  const signatureChanged = internalState.signature !== actionSignature;
  if (signatureChanged) {
    internalCheckedIds = new Set<string>();
    setInternalState({
      signature: actionSignature,
      checkedIds: internalCheckedIds,
    });
  }

  const checkedIds = signatureChanged
    ? internalCheckedIds
    : (controlledCheckedIds ?? internalCheckedIds);

  const checkedCount = useMemo(() => {
    let count = 0;
    for (const action of actions) {
      if (checkedIds.has(action.id)) {
        count += 1;
      }
    }
    return count;
  }, [actions, checkedIds]);

  const total = actions.length;
  const allDone = total > 0 && checkedCount === total;
  const previousAllDoneRef = useRef(allDone);
  const lastSignatureRef = useRef(actionSignature);

  useEffect(() => {
    if (lastSignatureRef.current !== actionSignature) {
      // A new letter replaced the list: drop the previous completion state and
      // never fire the success haptic for a positional-id collision.
      lastSignatureRef.current = actionSignature;
      previousAllDoneRef.current = allDone;
      if (isControlled) {
        onCheckedIdsChange?.(new Set<string>());
      }
      return;
    }

    if (allDone && !previousAllDoneRef.current) {
      void triggerSuccessHaptic();
    }
    previousAllDoneRef.current = allDone;
  }, [actionSignature, allDone, isControlled, onCheckedIdsChange]);

  function updateCheckedIds(next: ReadonlySet<string>): void {
    if (isControlled) {
      onCheckedIdsChange?.(next);
      return;
    }
    setInternalState({ signature: actionSignature, checkedIds: next });
  }

  function toggle(actionId: string): void {
    const next = new Set(checkedIds);
    if (next.has(actionId)) {
      next.delete(actionId);
    } else {
      next.add(actionId);
    }
    updateCheckedIds(next);
  }

  function reset(): void {
    updateCheckedIds(new Set<string>());
  }

  if (total === 0) {
    return (
      <View
        style={[
          styles.emptyCard,
          getCardShadow(tokens),
          {
            backgroundColor: tokens.surface,
            borderColor: tokens.border,
            borderWidth: tokens.borderWidth,
          },
        ]}
      >
        <Ionicons
          name="checkmark-done-circle-outline"
          size={28}
          color={tokens.successText}
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
        <Text
          style={[
            styles.emptyText,
            {
              color: tokens.text,
              fontFamily: tokens.fonts.bodySemiBold,
              fontSize: tokens.baseFontSize,
              letterSpacing: tokens.letterSpacing,
              lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
            },
          ]}
        >
          Ce courrier ne demande aucune démarche de votre part.
        </Text>
      </View>
    );
  }

  const counterLabel =
    total > 1
      ? `${checkedCount} / ${total} démarches faites`
      : `${checkedCount} / 1 démarche faite`;
  const progress = checkedCount / total;

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.progressCard,
          getCardShadow(tokens),
          {
            backgroundColor: tokens.surfaceSand,
            borderColor: tokens.border,
            borderWidth: tokens.borderWidth,
          },
        ]}
      >
        <View style={styles.progressHeader}>
          <Text
            style={[
              styles.counter,
              {
                color: tokens.text,
                fontFamily: tokens.fonts.bodySemiBold,
                fontSize: tokens.baseFontSize,
                fontVariant: ["tabular-nums"],
                letterSpacing: tokens.letterSpacing,
                lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
              },
            ]}
            accessibilityLiveRegion="polite"
          >
            {counterLabel}
          </Text>

          {checkedCount > 0 ? (
            <PressableScale
              haptic="selection"
              accessibilityLabel="Tout décocher"
              accessibilityHint="Décoche toutes les démarches de ce courrier"
              onPress={reset}
              style={[
                styles.resetButton,
                {
                  backgroundColor: tokens.bg,
                  borderColor: tokens.controlBorder,
                  borderWidth: tokens.borderWidth,
                },
              ]}
              contentStyle={styles.resetContent}
            >
              <Ionicons
                name="refresh-outline"
                size={16}
                color={tokens.primary}
                accessible={false}
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
              <Text
                style={{
                  color: tokens.text,
                  fontFamily: tokens.fonts.bodySemiBold,
                  fontSize: tokens.smallFontSize,
                  letterSpacing: tokens.letterSpacing,
                  lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
                }}
              >
                Tout décocher
              </Text>
            </PressableScale>
          ) : null}
        </View>

        <ProgressBar
          progress={progress}
          allDone={allDone}
          total={total}
          checkedCount={checkedCount}
          tokens={tokens}
        />

        {allDone ? <CompletionBanner tokens={tokens} /> : null}
      </View>

      {actions.map((action) => {
        const checked = checkedIds.has(action.id);
        const rowColor = checked ? tokens.successText : undefined;

        return (
          <PressableScale
            key={action.id}
            haptic="selection"
            scaleValue={0.98}
            accessibilityRole="checkbox"
            accessibilityState={{ checked }}
            accessibilityLabel={action.label}
            accessibilityHint={
              checked
                ? "Décoche cette démarche"
                : "Coche cette démarche quand elle est faite"
            }
            onPress={() => toggle(action.id)}
            style={[
              styles.row,
              {
                backgroundColor: checked ? tokens.successBg : tokens.surface,
                borderColor: checked ? tokens.successText : tokens.controlBorder,
                borderWidth: tokens.borderWidth,
              },
            ]}
            contentStyle={styles.rowContent}
          >
            <AnimatedCheckbox checked={checked} tokens={tokens} />

            <View style={styles.body}>
              <Text
                style={[
                  styles.label,
                  {
                    color: checked ? tokens.successText : tokens.text,
                    fontFamily: tokens.fonts.bodySemiBold,
                    fontSize: tokens.baseFontSize,
                    letterSpacing: tokens.letterSpacing,
                    lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
                    textDecorationLine: checked ? "line-through" : "none",
                  },
                ]}
              >
                {action.label}
              </Text>

              {action.deadline !== null && action.deadline.length > 0 ? (
                <MetaLine
                  icon="calendar-outline"
                  text={`Échéance : ${action.deadline}`}
                  color={rowColor ?? tokens.muted}
                  tokens={tokens}
                />
              ) : null}

              {action.contact !== null && action.contact.length > 0 ? (
                <MetaLine
                  icon="call-outline"
                  text={`Contact : ${action.contact}`}
                  color={rowColor ?? tokens.muted}
                  tokens={tokens}
                />
              ) : null}

              {action.requiredDocs.length > 0 ? (
                <MetaLine
                  icon="document-attach-outline"
                  text={`Documents : ${action.requiredDocs.join(", ")}`}
                  color={rowColor ?? tokens.muted}
                  tokens={tokens}
                />
              ) : null}
            </View>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  emptyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    padding: 16,
  },
  emptyText: {
    flex: 1,
    flexShrink: 1,
    textAlign: "left",
  },
  progressCard: {
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  progressHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  counter: {
    flexShrink: 1,
    textAlign: "left",
  },
  resetButton: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 999,
    justifyContent: "center",
  },
  resetContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
  },
  track: {
    height: 8,
    borderRadius: 999,
    borderWidth: 1,
    overflow: "hidden",
    width: "100%",
  },
  fill: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 999,
  },
  doneBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  doneText: {
    flex: 1,
    flexShrink: 1,
    textAlign: "left",
  },
  row: {
    minHeight: CHECKBOX_TOUCH_TARGET,
    borderRadius: 18,
    justifyContent: "center",
  },
  rowContent: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 14,
  },
  checkbox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    flex: 1,
    flexShrink: 1,
    gap: 4,
  },
  label: {
    textAlign: "left",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
  },
  metaIcon: {
    marginTop: 2,
  },
});
