import type { JSX } from "react";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Constants from "expo-constants";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import type { TranslateResult } from "@falc/core";

import { AccessibilityBar } from "./src/components/AccessibilityBar";
import { BottomSheet } from "./src/components/BottomSheet";
import { useFalcFonts } from "./src/fonts";
import { HomeScreen } from "./src/screens/HomeScreen";
import { ResultScreen } from "./src/screens/ResultScreen";
import {
  configureApiFromHostUri,
  fetchHealth,
  type ApiMode,
} from "./src/services/api";
import {
  DEFAULT_ACCESSIBILITY_PREFS,
  getThemeTokens,
  type AccessibilityPrefs,
} from "./src/theme";
import { stopSpeech } from "./src/utils/speech";
import {
  installWebNativeBaseline,
  syncWebThemeColor,
} from "./src/utils/web-native";

/**
 * FALC — accessible mobile app (iOS / Android / web).
 *
 * Zero storage: the translated document only lives in React state for the
 * duration of the session; nothing is written to disk or logged.
 */
export default function App(): JSX.Element {
  // Non-blocking offline font preload: screens render immediately with the
  // bundled Lucis families while they register, or fall back gracefully if
  // loading fails. Nothing waits on the fonts to paint or interact.
  useFalcFonts();

  const [prefs, setPrefs] = useState<AccessibilityPrefs>(
    DEFAULT_ACCESSIBILITY_PREFS,
  );
  const [result, setResult] = useState<TranslateResult | null>(null);
  const [resultVersion, setResultVersion] = useState(0);
  const [apiMode, setApiMode] = useState<ApiMode>("demo");
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [a11ySheetOpen, setA11ySheetOpen] = useState(false);
  const tokens = getThemeTokens(prefs);

  useEffect(() => {
    installWebNativeBaseline();
  }, []);

  useEffect(() => {
    syncWebThemeColor(tokens.bg, tokens.isHighContrast);
  }, [tokens.bg, tokens.isHighContrast]);

  useEffect(() => {
    configureApiFromHostUri(Constants.expoConfig?.hostUri ?? null);

    let cancelled = false;

    fetchHealth()
      .then((health) => {
        if (!cancelled) {
          setApiMode(health.mode);
          setApiOnline(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setApiMode("demo");
          setApiOnline(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function handleResult(nextResult: TranslateResult): void {
    setResult(nextResult);
    setResultVersion((version) => version + 1);
  }

  function handleNewLetter(): void {
    stopSpeech();
    setResult(null);
  }

  return (
    <GestureHandlerRootView style={styles.gestureRoot}>
      <SafeAreaProvider>
        <StatusBar style={prefs.highContrast ? "light" : "dark"} />
        <SafeAreaView
          style={[styles.safeArea, { backgroundColor: tokens.bg }]}
          edges={["top", "bottom", "left", "right"]}
        >
          <View style={[styles.root, { backgroundColor: tokens.bg }]}>
            {result === null ? (
              <HomeScreen
                prefs={prefs}
                apiMode={apiMode}
                apiOnline={apiOnline}
                onResult={handleResult}
                onOpenAccessibility={() => setA11ySheetOpen(true)}
              />
            ) : (
              <ResultScreen
                key={resultVersion}
                result={result}
                prefs={prefs}
                onPrefsChange={setPrefs}
                onNewLetter={handleNewLetter}
                onOpenAccessibility={() => setA11ySheetOpen(true)}
              />
            )}
          </View>
        </SafeAreaView>

        <BottomSheet
          visible={a11ySheetOpen}
          onClose={() => setA11ySheetOpen(false)}
          title="Confort de lecture"
          subtitle="Adaptez la taille, le contraste et la voix à vos besoins."
          prefs={prefs}
        >
          <AccessibilityBar
            prefs={prefs}
            onChange={setPrefs}
            showHeader={false}
          />
        </BottomSheet>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  gestureRoot: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  root: {
    flex: 1,
    alignItems: "stretch",
  },
});
