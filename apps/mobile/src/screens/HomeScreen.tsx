import type { JSX } from "react";
import { useRef, useState } from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { File as ExpoFile } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import {
  SAMPLE_LETTERS,
  type TranslateInput,
  type TranslateResult,
} from "@falc/core";

import { AccessibilityTrigger } from "../components/AccessibilityBar";
import { BottomSheet } from "../components/BottomSheet";
import { DecorativeIcon } from "../components/DecorativeIcon";
import { PressableScale } from "../components/PressableScale";
import { TranslationLoader } from "../components/TranslationLoader";
import { translateLetter, type ApiMode } from "../services/api";
import {
  LARGE_TOUCH_TARGET,
  MIN_TOUCH_TARGET,
  getCardShadow,
  getThemeTokens,
  headingLineHeightFor,
  headingTracking,
  lineHeightFor,
  type AccessibilityPrefs,
} from "../theme";
import { triggerSelectionHaptic } from "../utils/haptics";

export interface HomeScreenProps {
  prefs: AccessibilityPrefs;
  apiMode: ApiMode;
  apiOnline: boolean | null;
  onResult: (result: TranslateResult) => void;
  onOpenAccessibility: () => void;
}

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MIN_LOADING_MS = 900;
const LOADER_STEP_MS = 700;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function messageFromError(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.trim();
  }

  return "Une erreur est survenue. Veuillez réessayer.";
}

function guessMimeType(fileName: string): string {
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".pdf")) {
    return "application/pdf";
  }
  if (lower.endsWith(".png")) {
    return "image/png";
  }
  if (lower.endsWith(".webp")) {
    return "image/webp";
  }
  if (lower.endsWith(".heic") || lower.endsWith(".heif")) {
    return "image/heic";
  }

  return "image/jpeg";
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => {
      reject(new Error("Impossible de lire ce fichier. Essayez un autre document."));
    };

    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIndex = result.indexOf(",");
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };

    reader.readAsDataURL(blob);
  });
}

async function readDocumentAsBase64(
  asset: DocumentPicker.DocumentPickerAsset,
): Promise<string> {
  if (Platform.OS === "web") {
    if (asset.file !== undefined && asset.file !== null) {
      return blobToBase64(asset.file);
    }

    const response = await fetch(asset.uri);
    return blobToBase64(await response.blob());
  }

  return new ExpoFile(asset.uri).base64();
}

/**
 * Best-effort removal of the transient file created by the OS picker once its
 * bytes have been read into RAM. Keeps the "zero disk persistence" promise.
 */
async function removeTemporaryFile(uri: string): Promise<void> {
  if (Platform.OS === "web") {
    if (uri.startsWith("blob:")) {
      URL.revokeObjectURL(uri);
    }
    return;
  }

  try {
    const tempFile = new ExpoFile(uri);
    if (tempFile.exists) {
      tempFile.delete();
    }
  } catch {
    // Content providers may own the URI: nothing we are allowed to delete.
  }
}

/**
 * The four demo letters share three category values, so the editorial pill is
 * derived from the category and, for the two health letters, from the sender.
 * `#143FAE` on `#E8EEFC` (`primary` on `primarySoft`) is 7.68:1 — AAA.
 */
function sampleCategoryPill(category: string, sender: string): string {
  if (category === "logement") {
    return "CAF";
  }
  if (category === "handicap") {
    return "MDPH";
  }
  if (category === "santé") {
    return sender.toLowerCase().includes("mutuelle") ? "MUTUELLE" : "SANTÉ";
  }

  return category.toUpperCase();
}

export function HomeScreen({
  prefs,
  apiMode,
  apiOnline,
  onResult,
  onOpenAccessibility,
}: HomeScreenProps): JSX.Element {
  const tokens = getThemeTokens(prefs);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [stepIndex, setStepIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [piiProtection, setPiiProtection] = useState(true);
  const [pasteVisible, setPasteVisible] = useState(false);
  const [pastedText, setPastedText] = useState("");

  const isLive = apiOnline === true && apiMode === "live";
  const secondaryBasis = prefs.textScale === "xlarge" ? 240 : 150;

  const loaderSteps = [
    "Lecture du courrier",
    piiProtection
      ? "Masquage des données personnelles"
      : "Préparation du document",
    "Traduction en FALC",
    "Vérification de la qualité FALC",
  ];

  async function runTranslation(
    input: TranslateInput,
    label: string,
  ): Promise<void> {
    if (busyRef.current) {
      return;
    }

    busyRef.current = true;
    setBusy(true);
    setBusyLabel(label);
    setStepIndex(0);
    setError(null);

    const startedAt = Date.now();
    const timer = setInterval(() => {
      setStepIndex((current) =>
        Math.min(current + 1, loaderSteps.length - 1),
      );
    }, LOADER_STEP_MS);

    try {
      const result = await translateLetter({
        ...input,
        piiProtection,
      });

      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_LOADING_MS) {
        await wait(MIN_LOADING_MS - elapsed);
      }

      setStepIndex(loaderSteps.length);
      onResult(result);
    } catch (translationError) {
      setError(messageFromError(translationError));
    } finally {
      clearInterval(timer);
      busyRef.current = false;
      setBusy(false);
      setStepIndex(0);
    }
  }

  async function handleImageResult(
    result: ImagePicker.ImagePickerResult,
    label: string,
  ): Promise<void> {
    if (result.canceled) {
      return;
    }

    const asset = result.assets[0];
    if (asset === undefined) {
      return;
    }

    if ((asset.fileSize ?? 0) > MAX_UPLOAD_BYTES) {
      await removeTemporaryFile(asset.uri);
      setError("Cette image est trop volumineuse (10 Mo maximum).");
      return;
    }

    if (typeof asset.base64 !== "string" || asset.base64.length === 0) {
      await removeTemporaryFile(asset.uri);
      setError(
        "La photo n'a pas pu être lue. Essayez de l'importer depuis vos fichiers.",
      );
      return;
    }

    await removeTemporaryFile(asset.uri);

    await runTranslation(
      {
        fileBase64: asset.base64,
        mimeType: asset.mimeType ?? "image/jpeg",
      },
      label,
    );
  }

  async function handleCamera(): Promise<void> {
    if (busyRef.current) {
      return;
    }

    setError(null);

    try {
      if (Platform.OS === "web") {
        // Browsers cannot open a native camera: use the image file picker.
        const picked = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          base64: true,
          quality: 0.8,
        });
        await handleImageResult(picked, "Photo du courrier");
        return;
      }

      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setError(
          "L'accès à l'appareil photo est nécessaire pour photographier votre courrier. Vous pouvez aussi importer un PDF ou une image.",
        );
        return;
      }

      const picked = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        base64: true,
        quality: 0.8,
      });
      await handleImageResult(picked, "Photo du courrier");
    } catch (cameraError) {
      setError(messageFromError(cameraError));
    }
  }

  async function handleDocument(): Promise<void> {
    if (busyRef.current) {
      return;
    }

    setError(null);

    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf", "image/*"],
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (picked.canceled) {
        return;
      }

      const asset = picked.assets[0];
      if (asset === undefined) {
        return;
      }

      if ((asset.size ?? 0) > MAX_UPLOAD_BYTES) {
        await removeTemporaryFile(asset.uri);
        setError("Ce fichier est trop volumineux (10 Mo maximum).");
        return;
      }

      const mimeType = asset.mimeType ?? guessMimeType(asset.name);
      if (mimeType !== "application/pdf" && !mimeType.startsWith("image/")) {
        await removeTemporaryFile(asset.uri);
        setError("Format non pris en charge : choisissez un PDF ou une image.");
        return;
      }

      let base64: string;
      try {
        base64 = await readDocumentAsBase64(asset);
      } finally {
        await removeTemporaryFile(asset.uri);
      }

      await runTranslation(
        { fileBase64: base64, mimeType },
        "Fichier importé",
      );
    } catch (documentError) {
      setError(messageFromError(documentError));
    }
  }

  function handlePasteSubmit(): void {
    const text = pastedText.trim();
    if (text.length === 0) {
      return;
    }

    setPasteVisible(false);
    setPastedText("");
    void runTranslation({ text }, "Texte collé");
  }

  function handleSample(sampleId: string, label: string): void {
    void runTranslation({ sampleId }, `Exemple : ${label}`);
  }

  return (
    <>
      <ScrollView
        style={[styles.screen, { backgroundColor: tokens.bg }]}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.headerBar}>
          <View style={styles.brandRow}>
            <Text
              accessibilityRole="header"
              style={[
                styles.brand,
                {
                  color: tokens.primary,
                  fontSize: tokens.headingFontSize + 2,
                  letterSpacing: headingTracking(
                    tokens.headingFontSize + 2,
                    tokens,
                  ),
                  lineHeight: headingLineHeightFor(
                    tokens.headingFontSize + 2,
                    tokens,
                  ),
                },
              ]}
            >
              FALC
            </Text>
            <View
              style={[styles.brandDot, { backgroundColor: tokens.primary }]}
            />
          </View>

          <View style={styles.headerActions}>
            <View
              style={[
                styles.modeBadge,
                {
                  backgroundColor: isLive ? tokens.successBg : tokens.warnBg,
                  borderColor: isLive ? tokens.successText : tokens.warnText,
                  borderWidth: tokens.borderWidth,
                },
              ]}
            >
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: isLive
                      ? tokens.successText
                      : tokens.warnText,
                  },
                ]}
              />
              <Text
                style={{
                  color: isLive ? tokens.successText : tokens.warnText,
                  fontSize: tokens.smallFontSize,
                  fontWeight: "800",
                  letterSpacing: tokens.letterSpacing,
                  textAlign: "left",
                }}
              >
                {isLive ? "Live Mistral" : "Mode démo"}
              </Text>
            </View>

            <AccessibilityTrigger
              prefs={prefs}
              onPress={onOpenAccessibility}
            />
          </View>
        </View>

        <View style={styles.hero}>
          <Text
            accessibilityRole="header"
            style={[
              styles.heroTitle,
              {
                color: tokens.text,
                fontSize: tokens.headingFontSize + 6,
                letterSpacing: headingTracking(
                  tokens.headingFontSize + 6,
                  tokens,
                ),
                lineHeight: headingLineHeightFor(
                  tokens.headingFontSize + 6,
                  tokens,
                ),
              },
            ]}
          >
            Comprenez vos courriers simplement.
          </Text>

          <View style={styles.privacyLine}>
            <DecorativeIcon
              name="lock-closed-outline"
              size={15}
              color={tokens.successText}
            />
            <Text
              style={{
                color: tokens.muted,
                flexShrink: 1,
                fontSize: tokens.smallFontSize,
                letterSpacing: tokens.letterSpacing,
                lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
                textAlign: "left",
              }}
            >
              Zéro donnée stockée — tout reste en mémoire.
            </Text>
          </View>
        </View>

        {/*
          The action deck renders immediately: no entrance animation and no
          stagger. On a 390x844 phone every primary action stays above the fold.
        */}
        <View style={styles.actionDeck}>
          <PressableScale
            haptic="light"
            accessibilityLabel="Prendre en photo"
            accessibilityHint="Photographie un courrier avec l'appareil photo"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={() => {
              void handleCamera();
            }}
            style={[
              styles.primaryCta,
              getCardShadow(tokens),
              {
                backgroundColor: tokens.primary,
                opacity: busy ? 0.55 : 1,
              },
            ]}
            contentStyle={styles.primaryCtaContent}
          >
            <View
              style={[
                styles.ctaIconBadge,
                { backgroundColor: tokens.primaryText },
              ]}
            >
              <DecorativeIcon
                name="camera-outline"
                size={24}
                color={tokens.primary}
              />
            </View>

            <View style={styles.ctaTextBlock}>
              <Text
                style={{
                  color: tokens.primaryText,
                  fontSize: tokens.baseFontSize + 2,
                  fontWeight: "800",
                  letterSpacing: tokens.letterSpacing,
                  lineHeight: lineHeightFor(tokens.baseFontSize + 2, tokens),
                  textAlign: "left",
                }}
              >
                Prendre en photo
              </Text>
              <Text
                style={{
                  color: tokens.primaryText,
                  fontSize: tokens.smallFontSize,
                  fontWeight: "600",
                  letterSpacing: tokens.letterSpacing,
                  lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
                  textAlign: "left",
                }}
              >
                Appareil photo
              </Text>
            </View>
          </PressableScale>

          <View style={styles.secondaryRow}>
            <PressableScale
              haptic="light"
              accessibilityLabel="Importer PDF / Image"
              accessibilityHint="Choisit un fichier PDF ou une image dans vos documents"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={() => {
                void handleDocument();
              }}
              style={[
                styles.secondaryAction,
                getCardShadow(tokens),
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.controlBorder,
                  borderWidth: tokens.borderWidth,
                  flexBasis: secondaryBasis,
                  opacity: busy ? 0.55 : 1,
                },
              ]}
              contentStyle={styles.secondaryActionContent}
            >
              <DecorativeIcon
                name="document-text-outline"
                size={22}
                color={tokens.primary}
              />
              <Text
                style={[
                  styles.secondaryLabel,
                  {
                    color: tokens.text,
                    fontSize: tokens.baseFontSize,
                    letterSpacing: tokens.letterSpacing,
                    lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
                  },
                ]}
              >
                Importer PDF / Image
              </Text>
            </PressableScale>

            <PressableScale
              haptic="light"
              accessibilityLabel="Coller un texte"
              accessibilityHint="Ouvre une zone pour coller le texte du courrier"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={() => setPasteVisible(true)}
              style={[
                styles.secondaryAction,
                getCardShadow(tokens),
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.controlBorder,
                  borderWidth: tokens.borderWidth,
                  flexBasis: secondaryBasis,
                  opacity: busy ? 0.55 : 1,
                },
              ]}
              contentStyle={styles.secondaryActionContent}
            >
              <DecorativeIcon
                name="clipboard-outline"
                size={22}
                color={tokens.primary}
              />
              <Text
                style={[
                  styles.secondaryLabel,
                  {
                    color: tokens.text,
                    fontSize: tokens.baseFontSize,
                    letterSpacing: tokens.letterSpacing,
                    lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
                  },
                ]}
              >
                Coller un texte
              </Text>
            </PressableScale>
          </View>

          {Platform.OS === "web" ? (
            <Text
              style={[
                styles.hint,
                {
                  color: tokens.muted,
                  fontSize: tokens.smallFontSize,
                  letterSpacing: tokens.letterSpacing,
                  lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
                },
              ]}
            >
              Sur ordinateur, « Prendre en photo » ouvre le sélecteur d'images
              du navigateur.
            </Text>
          ) : null}

          {apiOnline === false ? (
            <Text
              style={[
                styles.hint,
                {
                  color: tokens.warnText,
                  fontSize: tokens.smallFontSize,
                  letterSpacing: tokens.letterSpacing,
                  lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
                },
              ]}
            >
              L'API FALC n'est pas joignable. Les 4 exemples fonctionnent hors
              ligne ; vos documents personnels nécessitent l'API.
            </Text>
          ) : null}
        </View>

        {error !== null ? (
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
                  fontSize: tokens.baseFontSize,
                  fontWeight: "700",
                  letterSpacing: tokens.letterSpacing,
                  lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
                  textAlign: "left",
                }}
              >
                {error}
              </Text>
            </View>

            <PressableScale
              haptic="selection"
              accessibilityLabel="Fermer le message d'erreur"
              onPress={() => setError(null)}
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
                  fontSize: tokens.smallFontSize,
                  fontWeight: "800",
                  letterSpacing: tokens.letterSpacing,
                }}
              >
                Fermer
              </Text>
            </PressableScale>
          </View>
        ) : null}

        <View
          style={[
            styles.airlockCard,
            getCardShadow(tokens),
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.border,
              borderWidth: tokens.borderWidth,
            },
          ]}
        >
          <View
            style={[
              styles.airlockIcon,
              { backgroundColor: tokens.successBg },
            ]}
          >
            <DecorativeIcon
              name="shield-checkmark-outline"
              size={22}
              color={tokens.successText}
            />
          </View>

          <View style={styles.airlockBody}>
            <Text
              style={{
                color: tokens.text,
                fontSize: tokens.baseFontSize,
                fontWeight: "800",
                letterSpacing: tokens.letterSpacing,
                lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
                textAlign: "left",
              }}
            >
              Protéger mes données personnelles
            </Text>
            <Text
              style={{
                color: tokens.muted,
                fontSize: tokens.smallFontSize,
                letterSpacing: tokens.letterSpacing,
                lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
                textAlign: "left",
              }}
            >
              Noms, adresses, numéros et IBAN sont masqués avant l'envoi, puis
              restaurés localement. Rien n'est stocké ni journalisé.
            </Text>
          </View>

          <Switch
            accessibilityRole="switch"
            accessibilityLabel="Protection des données personnelles"
            accessibilityState={{ checked: piiProtection, disabled: busy }}
            accessibilityHint="Masque les données personnelles avant l'envoi"
            value={piiProtection}
            disabled={busy}
            onValueChange={(value) => {
              setPiiProtection(value);
              void triggerSelectionHaptic();
            }}
            // 3:1 against the card surface for the off track (WCAG 1.4.11).
            trackColor={{ false: tokens.controlBorder, true: tokens.primary }}
            thumbColor={piiProtection ? tokens.primaryText : tokens.surface}
            ios_backgroundColor={tokens.controlBorder}
            hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
          />
        </View>

        {busy ? (
          <TranslationLoader
            steps={loaderSteps}
            stepIndex={stepIndex}
            busyLabel={busyLabel}
            prefs={prefs}
          />
        ) : null}

        <View style={styles.section}>
          <Text
            accessibilityRole="header"
            style={[
              styles.sectionTitle,
              {
                color: tokens.text,
                fontSize: tokens.headingFontSize,
                letterSpacing: headingTracking(tokens.headingFontSize, tokens),
                lineHeight: headingLineHeightFor(
                  tokens.headingFontSize,
                  tokens,
                ),
              },
            ]}
          >
            Ou essayez un exemple
          </Text>
          <Text
            style={[
              styles.help,
              {
                color: tokens.muted,
                fontSize: tokens.smallFontSize,
                letterSpacing: tokens.letterSpacing,
                lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
              },
            ]}
          >
            4 courriers français déjà prêts. Un seul appui, sans compte.
          </Text>

          <View style={styles.sampleList}>
            {SAMPLE_LETTERS.map((sample) => (
              <PressableScale
                key={sample.id}
                haptic="light"
                scaleValue={0.98}
                accessibilityLabel={`Exemple : ${sample.label}. ${sample.description}`}
                accessibilityHint="Traduit cet exemple en Facile À Lire et à Comprendre"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={() => handleSample(sample.id, sample.label)}
                style={[
                  styles.sampleCard,
                  getCardShadow(tokens),
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.controlBorder,
                    borderWidth: tokens.borderWidth,
                    opacity: busy ? 0.55 : 1,
                  },
                ]}
                contentStyle={styles.sampleContent}
              >
                <View style={styles.sampleBody}>
                  <View
                    style={[
                      styles.categoryPill,
                      { backgroundColor: tokens.primarySoft },
                    ]}
                  >
                    <Text
                      style={{
                        color: tokens.primary,
                        fontSize: Math.max(12, tokens.smallFontSize - 1),
                        fontWeight: "800",
                        letterSpacing: Math.max(0.6, tokens.letterSpacing),
                        lineHeight: lineHeightFor(
                          Math.max(12, tokens.smallFontSize - 1),
                          tokens,
                        ),
                        textAlign: "left",
                      }}
                    >
                      {sampleCategoryPill(sample.category, sample.sender)}
                    </Text>
                  </View>

                  <Text
                    style={{
                      color: tokens.text,
                      fontSize: tokens.baseFontSize,
                      fontWeight: "800",
                      letterSpacing: tokens.letterSpacing,
                      lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
                      textAlign: "left",
                    }}
                  >
                    {sample.label}
                  </Text>
                  <Text
                    style={{
                      color: tokens.muted,
                      fontSize: tokens.smallFontSize,
                      fontWeight: "600",
                      letterSpacing: tokens.letterSpacing,
                      lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
                      textAlign: "left",
                    }}
                  >
                    {sample.sender}
                  </Text>
                  <Text
                    style={{
                      color: tokens.muted,
                      fontSize: tokens.smallFontSize,
                      letterSpacing: tokens.letterSpacing,
                      lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
                      textAlign: "left",
                    }}
                  >
                    {sample.description}
                  </Text>
                </View>

                <DecorativeIcon
                  name="chevron-forward"
                  size={20}
                  color={tokens.muted}
                />
              </PressableScale>
            ))}
          </View>
        </View>

        <Text
          style={[
            styles.footer,
            {
              color: tokens.muted,
              fontSize: tokens.smallFontSize,
              letterSpacing: tokens.letterSpacing,
              lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
            },
          ]}
        >
          FALC est une aide à la compréhension. Conservez toujours votre
          courrier original. Aucun document n'est enregistré.
        </Text>
      </ScrollView>

      <BottomSheet
        visible={pasteVisible}
        onClose={() => setPasteVisible(false)}
        title="Coller un texte"
        subtitle="Collez ici le texte de votre courrier. Il n'est jamais enregistré."
        prefs={prefs}
      >
        <TextInput
          multiline
          value={pastedText}
          onChangeText={setPastedText}
          placeholder="Collez le texte du courrier ici…"
          placeholderTextColor={tokens.muted}
          accessibilityLabel="Texte de votre courrier"
          textAlignVertical="top"
          style={[
            styles.textArea,
            {
              backgroundColor: tokens.bg,
              borderColor: tokens.controlBorder,
              borderWidth: tokens.borderWidth,
              color: tokens.text,
              // 17px minimum: below 16px iOS Safari zooms the whole page when
              // the field receives focus.
              fontSize: Math.max(tokens.baseFontSize, 17),
              letterSpacing: tokens.letterSpacing,
              lineHeight: lineHeightFor(
                Math.max(tokens.baseFontSize, 17),
                tokens,
              ),
            },
          ]}
        />

        <Text
          style={{
            color: tokens.muted,
            fontSize: tokens.smallFontSize,
            fontVariant: ["tabular-nums"],
            letterSpacing: tokens.letterSpacing,
            lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
            textAlign: "right",
          }}
        >
          {pastedText.length} caractères
        </Text>

        <View style={styles.sheetActions}>
          <PressableScale
            haptic="selection"
            accessibilityLabel="Annuler"
            onPress={() => {
              setPasteVisible(false);
              setPastedText("");
            }}
            style={[
              styles.sheetButton,
              {
                backgroundColor: tokens.bg,
                borderColor: tokens.controlBorder,
                borderWidth: tokens.borderWidth,
              },
            ]}
            contentStyle={styles.sheetButtonContent}
          >
            <Text
              style={{
                color: tokens.text,
                fontSize: tokens.baseFontSize,
                fontWeight: "800",
                letterSpacing: tokens.letterSpacing,
              }}
            >
              Annuler
            </Text>
          </PressableScale>

          <PressableScale
            haptic="light"
            accessibilityLabel="Traduire ce texte"
            accessibilityState={{ disabled: pastedText.trim().length === 0 }}
            disabled={pastedText.trim().length === 0}
            onPress={handlePasteSubmit}
            style={[
              styles.sheetButton,
              {
                backgroundColor: tokens.primary,
                borderColor: tokens.primary,
                borderWidth: tokens.borderWidth,
                opacity: pastedText.trim().length === 0 ? 0.5 : 1,
              },
            ]}
            contentStyle={styles.sheetButtonContent}
          >
            <Text
              style={{
                color: tokens.primaryText,
                fontSize: tokens.baseFontSize,
                fontWeight: "800",
                letterSpacing: tokens.letterSpacing,
              }}
            >
              Traduire ce texte
            </Text>
          </PressableScale>
        </View>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 48,
    gap: 22,
    maxWidth: 860,
    width: "100%",
    alignSelf: "center",
  },
  headerBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 6,
  },
  brand: {
    fontWeight: "900",
    textAlign: "left",
  },
  brandDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginBottom: 7,
  },
  headerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
  },
  modeBadge: {
    minHeight: 32,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  hero: {
    gap: 8,
    maxWidth: 640,
  },
  heroTitle: {
    fontWeight: "800",
    textAlign: "left",
  },
  privacyLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  actionDeck: {
    gap: 10,
  },
  primaryCta: {
    minHeight: LARGE_TOUCH_TARGET,
    borderRadius: 18,
  },
  primaryCtaContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  ctaIconBadge: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaTextBlock: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  secondaryRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  secondaryAction: {
    minHeight: LARGE_TOUCH_TARGET,
    flexGrow: 1,
    flexShrink: 1,
    borderRadius: 16,
  },
  secondaryActionContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  secondaryLabel: {
    flex: 1,
    flexShrink: 1,
    fontWeight: "700",
    textAlign: "left",
  },
  hint: {
    textAlign: "left",
    fontStyle: "italic",
  },
  errorCard: {
    borderRadius: 16,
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
    borderRadius: 10,
    alignSelf: "flex-start",
    justifyContent: "center",
  },
  errorDismissContent: {
    paddingHorizontal: 14,
  },
  airlockCard: {
    borderRadius: 18,
    padding: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  airlockIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  airlockBody: {
    flex: 1,
    flexShrink: 1,
    gap: 3,
  },
  section: {
    gap: 10,
  },
  sectionTitle: {
    fontWeight: "800",
    textAlign: "left",
  },
  help: {
    textAlign: "left",
  },
  sampleList: {
    gap: 10,
  },
  sampleCard: {
    minHeight: LARGE_TOUCH_TARGET,
    borderRadius: 16,
  },
  sampleContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
  },
  sampleBody: {
    flex: 1,
    flexShrink: 1,
    gap: 4,
  },
  categoryPill: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  footer: {
    textAlign: "left",
    marginTop: 4,
  },
  textArea: {
    minHeight: 180,
    borderRadius: 12,
    padding: 12,
    textAlign: "left",
  },
  sheetActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  sheetButton: {
    minHeight: MIN_TOUCH_TARGET,
    flexBasis: 140,
    flexGrow: 1,
    flexShrink: 1,
    borderRadius: 12,
    justifyContent: "center",
  },
  sheetButtonContent: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
});
