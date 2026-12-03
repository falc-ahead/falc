/**
 * Haptic feedback helpers.
 *
 * Every entry point is best-effort: web, simulators and devices without a
 * vibrator must never crash a screen because a tap did not buzz.
 */

import { Platform } from "react-native";
import * as Haptics from "expo-haptics";

async function runSafeHaptic(action: () => Promise<void>): Promise<void> {
  if (Platform.OS === "web") {
    return;
  }
  try {
    await action();
  } catch {
    // Haptics are decorative; swallowing the error keeps interactions intact.
  }
}

export function triggerSelectionHaptic(): Promise<void> {
  return runSafeHaptic(() => Haptics.selectionAsync());
}

export function triggerLightImpact(): Promise<void> {
  return runSafeHaptic(() =>
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  );
}

export function triggerMediumImpact(): Promise<void> {
  return runSafeHaptic(() =>
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  );
}

export function triggerSuccessHaptic(): Promise<void> {
  return runSafeHaptic(() =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  );
}

export function triggerErrorHaptic(): Promise<void> {
  return runSafeHaptic(() =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  );
}
