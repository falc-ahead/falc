import * as Speech from "expo-speech";

import type { SpeechRate } from "../theme";

/**
 * French text-to-speech with an explicit, user-controlled slow rate.
 * `Speech.speak` replaces any current utterance after an explicit stop.
 */
export function speakFalcText(
  text: string,
  rate: SpeechRate,
  onDone?: () => void,
): void {
  const trimmed = typeof text === "string" ? text.trim() : "";

  if (trimmed.length === 0) {
    onDone?.();
    return;
  }

  Speech.stop();
  Speech.speak(trimmed, {
    language: "fr-FR",
    rate: rate === "slow" ? 0.78 : 0.98,
    pitch: 1,
    onDone,
    onStopped: onDone,
    onError: onDone,
  });
}

/** Stops the current utterance immediately. */
export function stopSpeech(): void {
  Speech.stop();
}
