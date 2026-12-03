import { useEffect, useState, type JSX, type ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  type AccessibilityRole,
  type AccessibilityState,
  type GestureResponderEvent,
  type Insets,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  cubicBezier,
  useReducedMotion,
} from "react-native-reanimated";

import { EASE_OUT_BEZIER, MOTION_DURATIONS } from "../utils/motion-math";
import {
  triggerLightImpact,
  triggerMediumImpact,
  triggerSelectionHaptic,
} from "../utils/haptics";

export type PressableScaleHaptic = "selection" | "light" | "medium" | "none";

export interface PressableScaleProps {
  children: ReactNode;
  onPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  /** Scale reached while the surface is held. Defaults to 0.97. */
  scaleValue?: number;
  /** Causal haptic fired alongside onPress. Defaults to no haptic. */
  haptic?: PressableScaleHaptic;
  /**
   * Extra touch area around the visual surface. Applied to the wrapper and the
   * inner `Pressable` so iOS hit testing can reach the slop, while the outer
   * surface keeps its unscaled layout size (the press never shrinks the
   * target). Touches are still bounded by the component's parent.
   */
  hitSlop?: Insets | number;
  pressRetentionOffset?: Insets | number;
  /** Layout and visual style of the pressable surface. */
  style?: StyleProp<ViewStyle>;
  /** Style of the inner touch target, useful for padding or content layout. */
  contentStyle?: StyleProp<ViewStyle>;
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
  testID?: string;
}

function playHaptic(haptic: PressableScaleHaptic): void {
  switch (haptic) {
    case "selection":
      void triggerSelectionHaptic();
      break;
    case "light":
      void triggerLightImpact();
      break;
    case "medium":
      void triggerMediumImpact();
      break;
    case "none":
      break;
  }
}

/**
 * A press surface that compresses on touch using a Reanimated 4 CSS
 * transition, so the 120ms scale runs on the UI thread without a JS frame per
 * step. Under the system reduced-motion setting the scale is dropped entirely
 * and a short opacity shift carries the same causal feedback.
 */
export function PressableScale({
  children,
  onPress,
  disabled = false,
  scaleValue = 0.97,
  haptic = "none",
  hitSlop,
  pressRetentionOffset = 16,
  style,
  contentStyle,
  accessibilityRole,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  testID,
}: PressableScaleProps): JSX.Element {
  const reducedMotion = useReducedMotion();
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    if (disabled) {
      setPressed(false);
    }
  }, [disabled]);

  const flattenedStyle = StyleSheet.flatten(style);
  const baseOpacity =
    typeof flattenedStyle?.opacity === "number" ? flattenedStyle.opacity : 1;
  const scale = !reducedMotion && pressed ? scaleValue : 1;
  const visualStyle: ViewStyle = {
    transform: [{ scale }],
    ...(reducedMotion
      ? { opacity: pressed ? baseOpacity * 0.84 : baseOpacity }
      : null),
  };

  const transitionStyle = {
    transitionProperty: reducedMotion
      ? (["transform", "opacity"] as ("transform" | "opacity")[])
      : ("transform" as const),
    transitionDuration: `${MOTION_DURATIONS.press}ms` as const,
    transitionTimingFunction: cubicBezier(...EASE_OUT_BEZIER),
  };

  // Interactive wrappers should always announce as buttons unless the caller
  // deliberately overrides the role (e.g. a tab or link).
  const resolvedAccessibilityRole: AccessibilityRole | undefined =
    accessibilityRole ?? (onPress ? "button" : undefined);

  const resolvedAccessibilityState: AccessibilityState | undefined =
    disabled || accessibilityState
      ? {
          ...accessibilityState,
          disabled: disabled || accessibilityState?.disabled,
        }
      : undefined;

  function handlePress(event: GestureResponderEvent): void {
    if (disabled) {
      return;
    }
    playHaptic(haptic);
    onPress?.(event);
  }

  // The wrapper carries the same slop: iOS only descends into a view's
  // subviews for points inside its hit frame, and this wrapper sizes itself to
  // the visual surface. `Pressable` still owns the actual responder.
  return (
    <Animated.View
      hitSlop={hitSlop}
      style={[style, visualStyle, transitionStyle]}
    >
      <Pressable
        accessibilityRole={resolvedAccessibilityRole}
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={resolvedAccessibilityState}
        disabled={disabled}
        hitSlop={hitSlop}
        pressRetentionOffset={pressRetentionOffset}
        testID={testID}
        onPress={handlePress}
        onPressIn={() => {
          if (!disabled) {
            setPressed(true);
          }
        }}
        onPressOut={() => setPressed(false)}
        style={[styles.pressable, contentStyle]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pressable: {
    flexGrow: 1,
    alignSelf: "stretch",
    justifyContent: "center",
  },
});
