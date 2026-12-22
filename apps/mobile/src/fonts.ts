/**
 * Offline Lucis FALC font loading.
 *
 * All nine font files are bundled under `assets/fonts/` so the app renders the
 * Lucis typography without any network access.
 */
import { useFonts } from "expo-font";

export const FALC_FONT_MAP: Record<string, number> = {
  Newsreader_400Regular: require("../assets/fonts/Newsreader-Regular.ttf"),
  Newsreader_500Medium: require("../assets/fonts/Newsreader-Medium.ttf"),
  InstrumentSans_400Regular: require("../assets/fonts/InstrumentSans-Regular.ttf"),
  InstrumentSans_500Medium: require("../assets/fonts/InstrumentSans-Medium.ttf"),
  InstrumentSans_600SemiBold: require("../assets/fonts/InstrumentSans-SemiBold.ttf"),
  InstrumentSans_700Bold: require("../assets/fonts/InstrumentSans-Bold.ttf"),
  IBMPlexMono_400Regular: require("../assets/fonts/IBMPlexMono-Regular.ttf"),
  IBMPlexMono_500Medium: require("../assets/fonts/IBMPlexMono-Medium.ttf"),
  IBMPlexMono_600SemiBold: require("../assets/fonts/IBMPlexMono-SemiBold.ttf"),
};

export function useFalcFonts(): { loaded: boolean; error: Error | null } {
  const [loaded, error] = useFonts(FALC_FONT_MAP);
  return { loaded, error: error ?? null };
}
