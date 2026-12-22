import { useCallback, useEffect, useRef, type JSX, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from "react-native-gesture-handler";
import Animated, {
  Easing,
  Extrapolation,
  ReduceMotion,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import {
  MIN_TOUCH_TARGET,
  getCardShadow,
  getThemeTokens,
  headingLineHeightFor,
  headingTracking,
  lineHeightFor,
  type AccessibilityPrefs,
} from "../theme";
import { triggerLightImpact } from "../utils/haptics";
import {
  EASE_OUT_BEZIER,
  EASE_SHEET_BEZIER,
  MOTION_DURATIONS,
  projectMomentum,
  rubberbandClamp,
} from "../utils/motion-math";

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  prefs: AccessibilityPrefs;
  children: ReactNode;
}

const DEFAULT_SHEET_HEIGHT = 480;
const MIN_SHEET_HEIGHT = 320;
const BACKDROP_MAX_OPACITY = 0.55;

/**
 * Drag-to-dismiss bottom sheet.
 *
 * The grab area is limited to the handle and header bar so vertical scrolling
 * inside `children` never fights the pan gesture. A Modal is used for correct
 * native stacking, and its content is wrapped in `GestureHandlerRootView`
 * because RNGH needs its own root inside native modals.
 */
export function BottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  prefs,
  children,
}: BottomSheetProps): JSX.Element {
  const tokens = getThemeTokens(prefs);
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const { height: windowHeight } = useWindowDimensions();

  // Park the sheet fully below the viewport until the entrance starts. The
  // window height is always at least the 92%-capped sheet height, so the
  // first frame can never paint part of the sheet over the page.
  const concealedY = Math.max(windowHeight, DEFAULT_SHEET_HEIGHT);

  const translateY = useSharedValue(concealedY);
  const sheetHeight = useSharedValue(DEFAULT_SHEET_HEIGHT);
  const startY = useSharedValue(0);
  const sheetOpacity = useSharedValue(0);
  // Shared with the pan worklets so a spring-dismiss and a backdrop/close tap
  // cannot both commit an onClose. Cleared synchronously when a drag begins.
  const closing = useSharedValue(false);
  const hasMeasuredRef = useRef(false);
  const hasMeasuredEverRef = useRef(false);
  const hasEnteredRef = useRef(false);

  const finishDismiss = useCallback(() => {
    onClose();
  }, [onClose]);

  const playSnapHaptic = useCallback(() => {
    void triggerLightImpact();
  }, []);

  const enterSheet = useCallback(
    (fromY: number) => {
      hasEnteredRef.current = true;
      sheetOpacity.set(1);
      translateY.set(fromY);
      translateY.set(
        withTiming(0, {
          duration: 280,
          easing: Easing.bezier(...EASE_SHEET_BEZIER),
        }),
      );
    },
    [sheetOpacity, translateY],
  );

  const handleRequestDismiss = useCallback(() => {
    if (closing.get()) {
      return;
    }
    closing.set(true);

    cancelAnimation(translateY);
    cancelAnimation(sheetOpacity);

    if (reducedMotion) {
      sheetOpacity.set(
        withTiming(
          0,
          {
            duration: MOTION_DURATIONS.exit,
            easing: Easing.bezier(...EASE_OUT_BEZIER),
            reduceMotion: ReduceMotion.Never,
          },
          (finished) => {
            if (finished) {
              scheduleOnRN(finishDismiss);
            }
          },
        ),
      );
      return;
    }

    translateY.set(
      withTiming(
        Math.max(sheetHeight.get(), MIN_SHEET_HEIGHT) + 64,
        {
          duration: MOTION_DURATIONS.exit,
          easing: Easing.bezier(...EASE_SHEET_BEZIER),
        },
        (finished) => {
          if (finished) {
            scheduleOnRN(finishDismiss);
          }
        },
      ),
    );
  }, [
    closing,
    finishDismiss,
    reducedMotion,
    sheetHeight,
    sheetOpacity,
    translateY,
  ]);

  useEffect(() => {
    if (!visible) {
      cancelAnimation(translateY);
      cancelAnimation(sheetOpacity);
      closing.set(false);
      hasEnteredRef.current = false;
      hasMeasuredRef.current = false;
      sheetOpacity.set(0);
      translateY.set(concealedY);
      return;
    }

    // Already open (or closing): a reduced-motion toggle must not replay the
    // entrance or re-fade the backdrop and sheet.
    if (hasEnteredRef.current) {
      return;
    }

    closing.set(false);
    cancelAnimation(translateY);
    cancelAnimation(sheetOpacity);

    if (reducedMotion) {
      hasEnteredRef.current = true;
      translateY.set(0);
      sheetOpacity.set(0);
      sheetOpacity.set(
        withTiming(1, {
          duration: 200,
          easing: Easing.bezier(...EASE_OUT_BEZIER),
          reduceMotion: ReduceMotion.Never,
        }),
      );
      return;
    }

    if (hasMeasuredRef.current) {
      enterSheet(sheetHeight.get());
      return;
    }

    // Wait for the current content's onLayout so the slide starts from the
    // real height instead of the 480px fallback. The sheet stays transparent
    // and offscreen meanwhile. iOS keeps modal content mounted between
    // presentations, so an unchanged layout may not emit a new onLayout;
    // fall back to the last measurement (its hidden layout is still tracked)
    // rather than leaving the sheet invisible.
    sheetOpacity.set(0);
    translateY.set(concealedY);
    const fallbackMeasure = setTimeout(() => {
      if (hasEnteredRef.current || closing.get()) {
        return;
      }
      enterSheet(
        hasMeasuredEverRef.current
          ? sheetHeight.get()
          : Math.max(windowHeight, DEFAULT_SHEET_HEIGHT),
      );
    }, 32);

    return () => clearTimeout(fallbackMeasure);
  }, [
    closing,
    concealedY,
    enterSheet,
    reducedMotion,
    sheetHeight,
    sheetOpacity,
    translateY,
    visible,
    windowHeight,
  ]);

  useEffect(() => {
    if (Platform.OS !== "web" || !visible) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        handleRequestDismiss();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleRequestDismiss, visible]);

  const pan = usePanGesture({
    activeOffsetY: [-10, 10],
    onActivate: () => {
      "worklet";
      cancelAnimation(translateY);
      // Grabbing mid-dismiss cancels the pending close, so the sheet can be
      // dragged back up and tapped closed again.
      closing.set(false);
      if (reducedMotion) {
        cancelAnimation(sheetOpacity);
        sheetOpacity.set(1);
      }
      startY.set(translateY.get());
    },
    onUpdate: (event) => {
      "worklet";
      const next = startY.get() + event.translationY;
      translateY.set(
        next >= 0
          ? next
          : rubberbandClamp(
              next,
              Math.max(sheetHeight.get(), MIN_SHEET_HEIGHT),
            ),
      );
    },
    onDeactivate: (event) => {
      "worklet";
      // A cancelled gesture (e.g. the OS interrupted it) must return home
      // without running the dismissal threshold or firing the commit haptic.
      if (event.canceled) {
        translateY.set(
          withSpring(0, {
            duration: MOTION_DURATIONS.sheetSpring,
            dampingRatio: 0.8,
            velocity: event.velocityY,
          }),
        );
        return;
      }

      const dismissThreshold =
        Math.max(sheetHeight.get(), MIN_SHEET_HEIGHT) * 0.35;

      if (
        translateY.get() + projectMomentum(event.velocityY) >
        dismissThreshold
      ) {
        // Block backdrop/close taps from starting a second dismissal while
        // this spring is in flight.
        closing.set(true);
        translateY.set(
          withSpring(
            Math.max(sheetHeight.get(), MIN_SHEET_HEIGHT) + 64,
            {
              duration: 280,
              dampingRatio: 1,
              velocity: event.velocityY,
              overshootClamping: true,
            },
            (finished) => {
              if (finished) {
                scheduleOnRN(finishDismiss);
              }
            },
          ),
        );
        return;
      }

      translateY.set(
        withSpring(0, {
          duration: MOTION_DURATIONS.sheetSpring,
          dampingRatio: 0.8,
          velocity: event.velocityY,
        }),
      );
      scheduleOnRN(playSnapHaptic);
    },
  });

  const backdropStyle = useAnimatedStyle(() => {
    const distance = Math.max(sheetHeight.get(), MIN_SHEET_HEIGHT);
    const backdropOpacity = interpolate(
      translateY.get(),
      [0, distance],
      [BACKDROP_MAX_OPACITY, 0],
      Extrapolation.CLAMP,
    );

    return {
      opacity: backdropOpacity * sheetOpacity.get(),
    };
  });

  const sheetStyle = useAnimatedStyle(() => ({
    // Opacity is always gated so the sheet cannot paint before the entrance
    // starts, even when layout is slow to reach JS.
    opacity: sheetOpacity.get(),
    transform: [{ translateY: translateY.get() }],
  }));

  function handleSheetLayout(event: LayoutChangeEvent): void {
    const height = event.nativeEvent.layout.height;
    if (height <= 0) {
      return;
    }

    sheetHeight.set(height);
    hasMeasuredRef.current = true;
    hasMeasuredEverRef.current = true;

    if (!visible || reducedMotion || hasEnteredRef.current || closing.get()) {
      return;
    }

    enterSheet(height);
  }

  const cardShadow = tokens.elevationEnabled
    ? {
        ...getCardShadow(tokens),
        shadowOffset: { width: 0, height: -6 },
        shadowOpacity: 0.14,
        shadowRadius: 24,
        elevation: 12,
      }
    : {};

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleRequestDismiss}
    >
      <GestureHandlerRootView style={styles.modalRoot}>
        <View style={styles.modalRoot}>
          <Animated.View
            style={[styles.backdrop, backdropStyle]}
            pointerEvents="box-none"
          >
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={handleRequestDismiss}
              accessible={false}
              testID="bottom-sheet-backdrop"
            />
          </Animated.View>

          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={styles.keyboardAvoider}
            pointerEvents="box-none"
          >
            <Animated.View
              accessibilityViewIsModal
              onLayout={handleSheetLayout}
              style={[
                styles.sheet,
                cardShadow,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.border,
                  borderTopWidth: tokens.borderWidth,
                  paddingBottom: Math.max(insets.bottom, 12) + 8,
                },
                sheetStyle,
              ]}
            >
              <View style={styles.headerRow}>
                <GestureDetector gesture={pan}>
                  <View style={styles.header}>
                    <View
                      style={[
                        styles.grabber,
                        { backgroundColor: tokens.borderStrong },
                      ]}
                    />
                    <Text
                      accessibilityRole="header"
                      style={[
                        styles.title,
                        {
                          color: tokens.text,
                          fontFamily: tokens.fonts.display,
                          fontSize: tokens.headingFontSize,
                          letterSpacing: headingTracking(
                            tokens.headingFontSize,
                            tokens,
                          ),
                          lineHeight: headingLineHeightFor(
                            tokens.headingFontSize,
                            tokens,
                          ),
                        },
                      ]}
                    >
                      {title}
                    </Text>
                    {subtitle ? (
                      <Text
                        style={[
                          styles.subtitle,
                          {
                            color: tokens.muted,
                            fontFamily: tokens.fonts.body,
                            fontSize: tokens.smallFontSize,
                            letterSpacing: tokens.letterSpacing,
                            lineHeight: lineHeightFor(
                              tokens.smallFontSize,
                              tokens,
                            ),
                          },
                        ]}
                      >
                        {subtitle}
                      </Text>
                    ) : null}
                  </View>
                </GestureDetector>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Fermer"
                  accessibilityHint="Ferme la feuille et revient à l'écran"
                  hitSlop={8}
                  onPress={handleRequestDismiss}
                  testID="bottom-sheet-close"
                  style={({ pressed }) => [
                    styles.closeButton,
                    {
                      backgroundColor: pressed
                        ? tokens.surfaceMuted
                        : tokens.surface,
                      borderColor: tokens.controlBorder,
                      borderWidth: tokens.borderWidth,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Ionicons name="close" size={22} color={tokens.text} />
                </Pressable>
              </View>

              <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {children}
              </ScrollView>
            </Animated.View>
          </KeyboardAvoidingView>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
  },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "#000000",
  },
  keyboardAvoider: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "92%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 8,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 20,
    gap: 12,
  },
  header: {
    flex: 1,
    alignItems: "center",
    paddingTop: 8,
    paddingBottom: 12,
  },
  grabber: {
    width: 44,
    height: 5,
    borderRadius: 999,
    marginBottom: 18,
  },
  title: {
    textAlign: "center",
  },
  subtitle: {
    marginTop: 4,
    textAlign: "center",
  },
  closeButton: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: MIN_TOUCH_TARGET / 2,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 8,
    gap: 16,
  },
});
