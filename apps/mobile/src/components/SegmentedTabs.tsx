import { useCallback, useEffect, useRef, type JSX } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import {
  MIN_TOUCH_TARGET,
  getCardShadow,
  getThemeTokens,
  lineHeightFor,
  type AccessibilityPrefs,
} from "../theme";
import { triggerSelectionHaptic } from "../utils/haptics";
import { EASE_IN_OUT_BEZIER, MOTION_DURATIONS } from "../utils/motion-math";

export interface SegmentedTabItem<T extends string> {
  key: T;
  label: string;
  badge?: string;
}

export interface SegmentedTabsProps<T extends string> {
  items: readonly SegmentedTabItem<T>[];
  value: T;
  onChange: (key: T) => void;
  prefs: AccessibilityPrefs;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

interface TabRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Segmented tab switcher with a single childless indicator pill.
 *
 * Each tab is measured with `onLayout`; the indicator animates translateX,
 * translateY, width and height so it stays accurate when large text forces
 * the track onto several rows of different heights. Tab panels themselves
 * switch instantly.
 */
export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  prefs,
  accessibilityLabel = "Sections",
  style,
}: SegmentedTabsProps<T>): JSX.Element {
  const tokens = getThemeTokens(prefs);
  const reducedMotion = useReducedMotion();
  const reducedMotionRef = useRef(reducedMotion);

  const rectsRef = useRef<Map<T, TabRect>>(new Map());
  const hasPositionedRef = useRef(false);

  const indicatorX = useSharedValue(0);
  const indicatorY = useSharedValue(0);
  const indicatorWidth = useSharedValue(0);
  const indicatorHeight = useSharedValue(0);
  const indicatorOpacity = useSharedValue(0);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  const placeIndicator = useCallback(
    (key: T, animate = true): void => {
      const rect = rectsRef.current.get(key);

      if (!rect) {
        indicatorOpacity.set(0);
        return;
      }

      if (
        !animate ||
        !hasPositionedRef.current ||
        reducedMotionRef.current
      ) {
        indicatorX.set(rect.x);
        indicatorY.set(rect.y);
        indicatorWidth.set(rect.width);
        indicatorHeight.set(rect.height);
        indicatorOpacity.set(1);
        hasPositionedRef.current = true;
        return;
      }

      const timing = {
        duration: MOTION_DURATIONS.tab,
        easing: Easing.bezier(...EASE_IN_OUT_BEZIER),
      };

      indicatorX.set(withTiming(rect.x, timing));
      indicatorY.set(withTiming(rect.y, timing));
      indicatorWidth.set(withTiming(rect.width, timing));
      indicatorHeight.set(withTiming(rect.height, timing));
      indicatorOpacity.set(1);
      hasPositionedRef.current = true;
    },
    [
      indicatorHeight,
      indicatorOpacity,
      indicatorWidth,
      indicatorX,
      indicatorY,
    ],
  );

  useEffect(() => {
    placeIndicator(value);
  }, [placeIndicator, value]);

  const handleTabLayout = useCallback(
    (key: T, event: LayoutChangeEvent): void => {
      const { x, y, width, height } = event.nativeEvent.layout;
      rectsRef.current.set(key, { x, y, width, height });

      if (key === value) {
        placeIndicator(key, false);
      }
    },
    [placeIndicator, value],
  );

  function handleSelect(key: T): void {
    void triggerSelectionHaptic();
    if (key !== value) {
      onChange(key);
    }
  }

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: indicatorOpacity.get(),
    width: indicatorWidth.get(),
    height: indicatorHeight.get(),
    transform: [
      { translateX: indicatorX.get() },
      { translateY: indicatorY.get() },
    ],
  }));

  const cardShadow = getCardShadow(tokens);

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.track,
        {
          backgroundColor: tokens.surfaceSand,
          borderColor: tokens.border,
          borderWidth: tokens.borderWidth,
        },
        style,
      ]}
    >
      <View style={styles.trackInner}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            cardShadow,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.controlBorder,
              borderWidth: tokens.borderWidth,
            },
            indicatorStyle,
          ]}
        />

        {items.map((item) => {
          const selected = item.key === value;

          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={
                item.badge ? `${item.label}, ${item.badge}` : item.label
              }
              onPress={() => handleSelect(item.key)}
              onLayout={(event) => handleTabLayout(item.key, event)}
              style={({ pressed }) => [
                styles.tab,
                { opacity: pressed ? 0.72 : 1 },
              ]}
            >
              <View style={styles.tabContent}>
                <Text
                  style={{
                    color: selected ? tokens.text : tokens.muted,
                    flexShrink: 1,
                    fontFamily: tokens.fonts.bodySemiBold,
                    fontSize: tokens.baseFontSize,
                    letterSpacing: tokens.letterSpacing,
                    lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
                    textAlign: "center",
                  }}
                >
                  {item.label}
                </Text>

                {item.badge ? (
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: tokens.primary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        {
                          color: tokens.primaryText,
                          fontFamily: tokens.fonts.monoMedium,
                          fontSize: Math.max(12, tokens.smallFontSize - 2),
                          lineHeight: lineHeightFor(
                            Math.max(12, tokens.smallFontSize - 2),
                            tokens,
                          ),
                        },
                      ]}
                    >
                      {item.badge}
                    </Text>
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    padding: 4,
    borderRadius: 999,
  },
  trackInner: {
    position: "relative",
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "stretch",
    gap: 4,
  },
  indicator: {
    position: "absolute",
    left: 0,
    top: 0,
    borderRadius: 999,
  },
  tab: {
    flexGrow: 1,
    flexBasis: "auto",
    flexShrink: 1,
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
  },
  tabContent: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  badge: {
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    fontVariant: ["tabular-nums"],
    textAlign: "center",
  },
});
