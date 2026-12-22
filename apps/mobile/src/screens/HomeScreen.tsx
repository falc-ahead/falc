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
  useWindowDimensions,
} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { File as ExpoFile } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import Svg, {
  Circle,
  Defs,
  Path,
  Pattern,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";
import {
  SAMPLE_LETTERS,
  type TranslateInput,
  type TranslateResult,
} from "@falc/core";

import { AccessibilityTrigger } from "../components/AccessibilityBar";
import { BottomSheet } from "../components/BottomSheet";
import { DecorativeIcon } from "../components/DecorativeIcon";
import { FalcLogo } from "../components/FalcLogo";
import { LucisPillButton } from "../components/LucisPillButton";
import { PressableScale } from "../components/PressableScale";
import { TranslationLoader } from "../components/TranslationLoader";
import { translateLetter, type ApiMode } from "../services/api";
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
const DESKTOP_BREAKPOINT = 820;
const DESKTOP_MAX_WIDTH = 1060;
const MOBILE_MAX_WIDTH = 860;

const PREVIEW_RING_SIZE = 44;
const PREVIEW_RING_STROKE = 4;
const PREVIEW_RING_RADIUS = (PREVIEW_RING_SIZE - PREVIEW_RING_STROKE) / 2;
const PREVIEW_RING_CIRCUMFERENCE = 2 * Math.PI * PREVIEW_RING_RADIUS;

const VALUE_PROPS: { title: string; description: string }[] = [
  {
    title: "Zéro stockage",
    description: "Aucun document n'est écrit sur l'appareil.",
  },
  {
    title: "Sas PII réversible local",
    description:
      "Les données sensibles sont masquées puis restaurées en mémoire.",
  },
  {
    title: "Audit déterministe /100",
    description: "Un score FALC lisible et vérifiable, sans boîte noire.",
  },
];

const HOW_STEPS: { number: string; title: string; description: string }[] = [
  {
    number: "01",
    title: "Capturer",
    description: "Photo, PDF ou texte collé : le courrier est lu en mémoire.",
  },
  {
    number: "02",
    title: "Masquer",
    description:
      "Noms, adresses, numéros et IBAN sont remplacés avant l'envoi.",
  },
  {
    number: "03",
    title: "Traduire & Auditer",
    description:
      "Le courrier devient un texte FALC clair, vérifié par un audit local sur 100.",
  },
  {
    number: "04",
    title: "Agir",
    description:
      "Cochez vos démarches, écoutez le résultat et exportez un PDF imprimable.",
  },
];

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

/** Lucis tinted paper per sample category. Flat dark surfaces in HC mode. */
function sampleCardTint(pill: string, tokens: ThemeTokens): string {
  switch (pill) {
    case "CAF":
      return tokens.surfaceSand;
    case "MDPH":
      return tokens.surfaceLavender;
    case "MUTUELLE":
      return tokens.surfaceBlush;
    case "SANTÉ":
      return tokens.surfaceSage;
    default:
      return tokens.surface;
  }
}

/**
 * Compact pastel aura for the desktop preview card. All ids are namespaced
 * `homePreviewAura*` so they never collide with the ScoreBadge aurora ids.
 * Opacity is capped at 0.38 and decorative strokes stay at 0.08 so worst-case
 * contrast for `#151918` text remains above 7:1 (AAA).
 */
function PreviewAura({ ink }: { ink: string }): JSX.Element {
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      viewBox="0 0 360 260"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Defs>
        <RadialGradient id="homePreviewAuraRose" cx="18%" cy="12%" r="52%">
          <Stop offset="0" stopColor="#F776BA" stopOpacity={0.32} />
          <Stop offset="1" stopColor="#F776BA" stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="homePreviewAuraPeach" cx="82%" cy="22%" r="48%">
          <Stop offset="0" stopColor="#FDBE94" stopOpacity={0.34} />
          <Stop offset="1" stopColor="#FDBE94" stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="homePreviewAuraLavender" cx="24%" cy="82%" r="50%">
          <Stop offset="0" stopColor="#8F7CF0" stopOpacity={0.3} />
          <Stop offset="1" stopColor="#8F7CF0" stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="homePreviewAuraMint" cx="84%" cy="86%" r="48%">
          <Stop offset="0" stopColor="#A8E6CF" stopOpacity={0.34} />
          <Stop offset="1" stopColor="#A8E6CF" stopOpacity={0} />
        </RadialGradient>
        <Pattern
          id="homePreviewAuraCrosshair"
          width="22"
          height="22"
          patternUnits="userSpaceOnUse"
        >
          <Path
            d="M11 8V14M8 11H14"
            stroke={ink}
            strokeOpacity={0.08}
            strokeWidth={1}
            strokeLinecap="round"
          />
        </Pattern>
      </Defs>

      <Rect x="0" y="0" width="360" height="260" fill="url(#homePreviewAuraRose)" />
      <Rect x="0" y="0" width="360" height="260" fill="url(#homePreviewAuraPeach)" />
      <Rect x="0" y="0" width="360" height="260" fill="url(#homePreviewAuraLavender)" />
      <Rect x="0" y="0" width="360" height="260" fill="url(#homePreviewAuraMint)" />
      <Rect
        x="0"
        y="0"
        width="360"
        height="260"
        fill="url(#homePreviewAuraCrosshair)"
      />
      <Path
        d="M-12 206 C 64 154, 138 224, 222 174 S 320 120, 372 154"
        fill="none"
        stroke={ink}
        strokeOpacity={0.08}
        strokeWidth={1}
        strokeDasharray="1 6"
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Compact 100/100 gauge echoed from the ScoreBadge language. */
function PreviewScoreRing({
  tokens,
  color,
}: {
  tokens: ThemeTokens;
  color: string;
}): JSX.Element {
  return (
    <Svg
      width={PREVIEW_RING_SIZE}
      height={PREVIEW_RING_SIZE}
      viewBox={`0 0 ${PREVIEW_RING_SIZE} ${PREVIEW_RING_SIZE}`}
      fill="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Circle
        cx={PREVIEW_RING_SIZE / 2}
        cy={PREVIEW_RING_SIZE / 2}
        r={PREVIEW_RING_RADIUS}
        fill="none"
        stroke={tokens.border}
        strokeWidth={PREVIEW_RING_STROKE}
      />
      <Circle
        cx={PREVIEW_RING_SIZE / 2}
        cy={PREVIEW_RING_SIZE / 2}
        r={PREVIEW_RING_RADIUS}
        fill="none"
        stroke={color}
        strokeWidth={PREVIEW_RING_STROKE}
        strokeLinecap="round"
        strokeDasharray={[
          PREVIEW_RING_CIRCUMFERENCE,
          PREVIEW_RING_CIRCUMFERENCE,
        ]}
        strokeDashoffset={0}
        transform={`rotate(-90 ${PREVIEW_RING_SIZE / 2} ${PREVIEW_RING_SIZE / 2})`}
      />
    </Svg>
  );
}

export function HomeScreen({
  prefs,
  apiMode,
  apiOnline,
  onResult,
  onOpenAccessibility,
}: HomeScreenProps): JSX.Element {
  const tokens = getThemeTokens(prefs);
  const { width } = useWindowDimensions();
  const isDesktop = width >= DESKTOP_BREAKPOINT;
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [stepIndex, setStepIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [piiProtection, setPiiProtection] = useState(true);
  const [pasteVisible, setPasteVisible] = useState(false);
  const [pastedText, setPastedText] = useState("");

  const isLive = apiOnline === true && apiMode === "live";
  const secondaryBasis: number | "100%" =
    prefs.textScale === "xlarge" || width < 480 ? "100%" : 190;
  const webSwitchProps =
    Platform.OS === "web"
      ? ({ activeThumbColor: tokens.primaryText } as Record<string, unknown>)
      : undefined;
  const contentMaxWidth = isDesktop ? DESKTOP_MAX_WIDTH : MOBILE_MAX_WIDTH;
  const previewSample = SAMPLE_LETTERS[0];
  const previewInk = tokens.auraEnabled ? "#151918" : tokens.text;
  // Darker secondary ink over the pastel aura: keeps >= 7:1 AAA even in the
  // worst case where all four translucent gradients overlap.
  const previewMuted = tokens.auraEnabled ? "#2B302F" : tokens.muted;
  const monoEyebrowSize = Math.max(12, tokens.smallFontSize - 2);
  const monoSmallSize = Math.max(12, tokens.smallFontSize - 1);
  const heroTitleSize = tokens.headingFontSize + (isDesktop ? 16 : 6);
  const previewTitleSize = Math.max(20, tokens.headingFontSize + 2);
  const statusSize = Math.max(12, tokens.smallFontSize - 2);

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

  const feedback = (
    <>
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
                fontFamily: tokens.fonts.bodySemiBold,
                fontSize: tokens.baseFontSize,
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

      {busy ? (
        <TranslationLoader
          steps={loaderSteps}
          stepIndex={stepIndex}
          busyLabel={busyLabel}
          prefs={prefs}
        />
      ) : null}
    </>
  );

  const actions = (
    <View style={styles.actionDeck}>
      <LucisPillButton
        variant="primary"
        label="Prendre en photo"
        subtitle="Appareil photo"
        icon="camera-outline"
        prefs={prefs}
        disabled={busy}
        haptic="light"
        onPress={() => {
          void handleCamera();
        }}
        accessibilityLabel="Prendre en photo"
        accessibilityHint="Photographie un courrier avec l'appareil photo"
        accessibilityState={{ disabled: busy }}
      />

      <View style={styles.secondaryRow}>
        <LucisPillButton
          variant="secondary"
          label="Importer PDF / Image"
          icon="document-text-outline"
          prefs={prefs}
          disabled={busy}
          onPress={() => {
            void handleDocument();
          }}
          accessibilityLabel="Importer PDF / Image"
          accessibilityHint="Choisit un fichier PDF ou une image dans vos documents"
          accessibilityState={{ disabled: busy }}
          style={{ flexGrow: 1, flexBasis: secondaryBasis }}
        />
        <LucisPillButton
          variant="secondary"
          label="Coller un texte"
          icon="clipboard-outline"
          prefs={prefs}
          disabled={busy}
          onPress={() => setPasteVisible(true)}
          accessibilityLabel="Coller un texte"
          accessibilityHint="Ouvre une zone pour coller le texte du courrier"
          accessibilityState={{ disabled: busy }}
          style={{ flexGrow: 1, flexBasis: secondaryBasis }}
        />
      </View>

      {Platform.OS === "web" ? (
        <Text
          style={[
            styles.hint,
            {
              color: tokens.muted,
              fontFamily: tokens.fonts.body,
              fontSize: tokens.smallFontSize,
              letterSpacing: tokens.letterSpacing,
              lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
            },
          ]}
        >
          Sur ordinateur, « Prendre en photo » ouvre le sélecteur d'images du
          navigateur.
        </Text>
      ) : null}

      {apiOnline === false ? (
        <Text
          style={[
            styles.hint,
            {
              color: tokens.warnText,
              fontFamily: tokens.fonts.body,
              fontSize: tokens.smallFontSize,
              letterSpacing: tokens.letterSpacing,
              lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
            },
          ]}
        >
          L'API FALC n'est pas joignable. Les 4 exemples fonctionnent hors ligne
          ; vos documents personnels nécessitent l'API.
        </Text>
      ) : null}
    </View>
  );

  const previewCard =
    previewSample !== undefined ? (
      <PressableScale
        haptic="light"
        scaleValue={0.985}
        accessibilityLabel={`Aperçu de l'exemple ${previewSample.label} : ${previewSample.demoDocument.title}, ${previewSample.demoDocument.sender}. Score 100 sur 100, Conforme.`}
        accessibilityHint="Ouvre cet exemple traduit en FALC"
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={() => handleSample(previewSample.id, previewSample.label)}
        style={[
          styles.previewCard,
          getPillShadow(tokens),
          {
            backgroundColor: tokens.auraEnabled ? "#FFFFFF" : tokens.surface,
            borderColor: tokens.controlBorder,
            borderWidth: tokens.borderWidth,
            opacity: busy ? 0.55 : 1,
          },
        ]}
        contentStyle={styles.previewContent}
      >
        <View style={styles.previewInner}>
          {tokens.auraEnabled ? <PreviewAura ink={previewInk} /> : null}

          <View style={styles.previewTopRow}>
            <Text
              style={{
                color: previewMuted,
                flexShrink: 1,
                fontFamily: tokens.fonts.monoMedium,
                fontSize: Math.max(12, tokens.smallFontSize - 3),
                letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 1.1,
                lineHeight: lineHeightFor(
                  Math.max(12, tokens.smallFontSize - 3),
                  tokens,
                ),
                textAlign: "left",
                textTransform: "uppercase",
              }}
            >
              Aperçu FALC · Exemple
            </Text>
            <View
              style={[
                styles.previewStatusPill,
                {
                  backgroundColor: tokens.successBg,
                  borderColor: tokens.successText,
                  borderWidth: tokens.borderWidth,
                },
              ]}
            >
              <Ionicons
                name="shield-checkmark"
                size={14}
                color={tokens.successText}
                accessible={false}
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
              <Text
                style={{
                  color: tokens.successText,
                  fontFamily: tokens.fonts.bodySemiBold,
                  fontSize: statusSize,
                  letterSpacing: tokens.letterSpacing,
                  lineHeight: lineHeightFor(statusSize, tokens),
                  textAlign: "left",
                }}
              >
                Conforme
              </Text>
            </View>
          </View>

          <Text
            style={{
              color: previewInk,
              fontFamily: tokens.fonts.display,
              fontSize: previewTitleSize,
              letterSpacing: headingTracking(previewTitleSize, tokens),
              lineHeight: headingLineHeightFor(previewTitleSize, tokens),
              textAlign: "left",
            }}
          >
            {previewSample.demoDocument.title}
          </Text>

          <Text
            style={{
              color: previewMuted,
              fontFamily: tokens.fonts.bodyMedium,
              fontSize: tokens.smallFontSize,
              letterSpacing: tokens.letterSpacing,
              lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
              textAlign: "left",
            }}
          >
            {previewSample.demoDocument.sender}
          </Text>

          <View
            style={[
              styles.previewScoreRow,
              {
                backgroundColor: tokens.auraEnabled
                  ? "rgba(255,255,255,0.82)"
                  : tokens.surfaceMuted,
                borderColor: tokens.border,
                borderWidth: tokens.borderWidth,
              },
            ]}
          >
            <PreviewScoreRing tokens={tokens} color={tokens.successText} />
            <View style={styles.previewScoreText}>
              <Text
                style={{
                  color: previewInk,
                  fontFamily: tokens.fonts.bodyBold,
                  fontSize: tokens.headingFontSize,
                  fontVariant: ["tabular-nums"],
                  letterSpacing: headingTracking(tokens.headingFontSize, tokens),
                  lineHeight: headingLineHeightFor(
                    tokens.headingFontSize,
                    tokens,
                  ),
                  textAlign: "left",
                }}
              >
                100/100
              </Text>
              <Text
                style={{
                  color: previewMuted,
                  fontFamily: tokens.fonts.mono,
                  fontSize: monoEyebrowSize,
                  letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 0.8,
                  lineHeight: lineHeightFor(monoEyebrowSize, tokens),
                  textAlign: "left",
                  textTransform: "uppercase",
                }}
              >
                Score FALC · Conforme
              </Text>
            </View>
          </View>

          <View style={styles.previewChecklist}>
            {previewSample.demoDocument.actions
              .slice(0, 2)
              .map((action, index) => (
                <View
                  key={action.id}
                  style={[
                    styles.previewCheckRow,
                    {
                      backgroundColor: tokens.auraEnabled
                        ? "rgba(255,255,255,0.86)"
                        : tokens.surface,
                      borderColor: tokens.controlBorder,
                      borderWidth: tokens.borderWidth,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.previewCheckCircle,
                      {
                        backgroundColor:
                          index === 0 ? tokens.successText : tokens.surface,
                        borderColor:
                          index === 0
                            ? tokens.successText
                            : tokens.controlBorder,
                        borderWidth: tokens.borderWidth,
                      },
                    ]}
                  >
                    {index === 0 ? (
                      <Ionicons
                        name="checkmark"
                        size={13}
                        color={tokens.auraEnabled ? "#FFFFFF" : tokens.primaryText}
                        accessible={false}
                        accessibilityElementsHidden
                        importantForAccessibility="no"
                      />
                    ) : null}
                  </View>
                  <Text
                    style={{
                      color: previewInk,
                      flex: 1,
                      flexShrink: 1,
                      fontFamily: tokens.fonts.bodyMedium,
                      fontSize: Math.max(12, tokens.smallFontSize - 1),
                      letterSpacing: tokens.letterSpacing,
                      lineHeight: lineHeightFor(
                        Math.max(12, tokens.smallFontSize - 1),
                        tokens,
                      ),
                      textAlign: "left",
                    }}
                  >
                    {action.label}
                  </Text>
                </View>
              ))}
          </View>

          <View style={styles.previewFooter}>
            <Text
              style={{
                color: previewMuted,
                flexShrink: 1,
                fontFamily: tokens.fonts.monoMedium,
                fontSize: statusSize,
                letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 0.6,
                lineHeight: lineHeightFor(statusSize, tokens),
                textAlign: "left",
              }}
            >
              Appuyez pour essayer cet exemple
            </Text>
            <View
              style={[
                styles.previewArrowBadge,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.controlBorder,
                  borderWidth: tokens.borderWidth,
                },
              ]}
            >
              <Ionicons
                name="arrow-up"
                size={15}
                color={previewInk}
                style={styles.arrowUpRight}
                accessible={false}
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
            </View>
          </View>
        </View>
      </PressableScale>
    ) : null;

  return (
    <>
      <ScrollView
        style={[styles.screen, { backgroundColor: tokens.bg }]}
        contentContainerStyle={[styles.content, { maxWidth: contentMaxWidth }]}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={[
            styles.headerPill,
            getPillShadow(tokens),
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.border,
              borderWidth: tokens.borderWidth,
            },
          ]}
        >
          <FalcLogo prefs={prefs} size="sm" />

          <View style={styles.headerActions}>
            <View
              style={[
                styles.statusPill,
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
                  fontFamily: tokens.fonts.monoMedium,
                  fontSize: statusSize,
                  letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 0.6,
                  lineHeight: lineHeightFor(statusSize, tokens),
                  textAlign: "left",
                  textTransform: "uppercase",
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

        <View style={isDesktop ? styles.heroRowDesktop : styles.heroColumn}>
          <View style={isDesktop ? styles.heroLeftDesktop : styles.heroLeftMobile}>
            <Text
              accessibilityRole="header"
              style={{
                color: tokens.text,
                fontFamily: tokens.fonts.display,
                fontSize: heroTitleSize,
                letterSpacing: headingTracking(heroTitleSize, tokens),
                lineHeight: headingLineHeightFor(heroTitleSize, tokens),
                textAlign: "left",
              }}
            >
              Comprenez vos courriers simplement.
            </Text>

            <View style={styles.lockLine}>
              <DecorativeIcon
                name="lock-closed-outline"
                size={15}
                color={tokens.successText}
              />
              <Text
                style={{
                  color: tokens.muted,
                  flexShrink: 1,
                  fontFamily: tokens.fonts.monoMedium,
                  fontSize: monoSmallSize,
                  letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 1.1,
                  lineHeight: lineHeightFor(monoSmallSize, tokens),
                  textAlign: "left",
                }}
              >
                ZÉRO DONNÉE STOCKÉE · EN MÉMOIRE
              </Text>
            </View>

            {actions}
            {feedback}
          </View>

          {isDesktop && previewCard !== null ? (
            <View style={styles.heroRightDesktop}>{previewCard}</View>
          ) : null}
        </View>

        {isDesktop ? (
          <View
            style={[
              styles.valueStrip,
              {
                borderTopColor: tokens.border,
                borderTopWidth: tokens.borderWidth,
              },
            ]}
          >
            {VALUE_PROPS.map((item, index) => (
              <View
                key={item.title}
                style={[
                  styles.valueItem,
                  index > 0
                    ? {
                        borderLeftColor: tokens.border,
                        borderLeftWidth: tokens.borderWidth,
                        paddingLeft: 20,
                      }
                    : null,
                ]}
              >
                <Text
                  style={{
                    color: tokens.text,
                    fontFamily: tokens.fonts.bodySemiBold,
                    fontSize: tokens.baseFontSize,
                    letterSpacing: tokens.letterSpacing,
                    lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
                    textAlign: "left",
                  }}
                >
                  {item.title}
                </Text>
                <Text
                  style={{
                    color: tokens.muted,
                    fontFamily: tokens.fonts.body,
                    fontSize: Math.max(12, tokens.smallFontSize - 1),
                    letterSpacing: tokens.letterSpacing,
                    lineHeight: lineHeightFor(
                      Math.max(12, tokens.smallFontSize - 1),
                      tokens,
                    ),
                    textAlign: "left",
                  }}
                >
                  {item.description}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        <View
          style={[
            styles.airlockCard,
            getCardShadow(tokens),
            {
              backgroundColor: tokens.surfaceSand,
              borderColor: tokens.border,
              borderWidth: tokens.borderWidth,
            },
          ]}
        >
          <View
            style={[
              styles.airlockIcon,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.border,
                borderWidth: tokens.borderWidth,
              },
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
                fontFamily: tokens.fonts.bodyBold,
                fontSize: tokens.baseFontSize,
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
                fontFamily: tokens.fonts.body,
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
            {...webSwitchProps}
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

        <View style={styles.section}>
          <Text
            accessibilityRole="header"
            style={{
              color: tokens.text,
              fontFamily: tokens.fonts.display,
              fontSize: tokens.headingFontSize,
              letterSpacing: headingTracking(tokens.headingFontSize, tokens),
              lineHeight: headingLineHeightFor(tokens.headingFontSize, tokens),
              textAlign: "left",
            }}
          >
            Ou essayez un exemple
          </Text>
          <Text
            style={{
              color: tokens.muted,
              fontFamily: tokens.fonts.body,
              fontSize: tokens.smallFontSize,
              letterSpacing: tokens.letterSpacing,
              lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
              textAlign: "left",
            }}
          >
            4 courriers français déjà prêts. Un seul appui, sans compte.
          </Text>

          <View
            style={[
              styles.sampleList,
              isDesktop ? styles.sampleListDesktop : null,
            ]}
          >
            {SAMPLE_LETTERS.map((sample, index) => {
              const pill = sampleCategoryPill(sample.category, sample.sender);
              const tint = sampleCardTint(pill, tokens);
              const number = String(index + 1).padStart(2, "0");

              return (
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
                    isDesktop ? styles.sampleCardDesktop : null,
                    getCardShadow(tokens),
                    {
                      backgroundColor: tint,
                      borderColor: tokens.controlBorder,
                      borderWidth: tokens.borderWidth,
                      opacity: busy ? 0.55 : 1,
                    },
                  ]}
                  contentStyle={styles.sampleContent}
                >
                  <View style={styles.sampleBody}>
                    <Text
                      style={{
                        color: tokens.muted,
                        fontFamily: tokens.fonts.monoMedium,
                        fontSize: monoEyebrowSize,
                        letterSpacing: tokens.isDysMode
                          ? tokens.letterSpacing
                          : 1.0,
                        lineHeight: lineHeightFor(monoEyebrowSize, tokens),
                        textAlign: "left",
                        textTransform: "uppercase",
                      }}
                    >
                      {number} · {pill}
                    </Text>

                    <Text
                      style={{
                        color: tokens.text,
                        fontFamily: tokens.fonts.bodyBold,
                        fontSize: tokens.baseFontSize,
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
                        fontFamily: tokens.fonts.bodyMedium,
                        fontSize: tokens.smallFontSize,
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
                        fontFamily: tokens.fonts.body,
                        fontSize: tokens.smallFontSize,
                        letterSpacing: tokens.letterSpacing,
                        lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
                        textAlign: "left",
                      }}
                    >
                      {sample.description}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.sampleArrow,
                      {
                        backgroundColor: tokens.surface,
                        borderColor: tokens.controlBorder,
                        borderWidth: tokens.borderWidth,
                      },
                    ]}
                  >
                    <Ionicons
                      name="arrow-up"
                      size={16}
                      color={tokens.text}
                      style={styles.arrowUpRight}
                      accessible={false}
                      accessibilityElementsHidden
                      importantForAccessibility="no"
                    />
                  </View>
                </PressableScale>
              );
            })}
          </View>
        </View>

        {isDesktop ? (
          <View
            style={[
              styles.howBand,
              {
                backgroundColor: tokens.isHighContrast
                  ? tokens.surface
                  : "#151918",
                borderColor: tokens.isHighContrast ? "#FFFFFF" : "transparent",
                borderWidth: tokens.isHighContrast ? 2 : 0,
              },
            ]}
          >
            <Text
              accessibilityRole="header"
              style={{
                color: "#F9F9F6",
                fontFamily: tokens.fonts.display,
                fontSize: tokens.headingFontSize + 6,
                letterSpacing: headingTracking(tokens.headingFontSize + 6, tokens),
                lineHeight: headingLineHeightFor(
                  tokens.headingFontSize + 6,
                  tokens,
                ),
                textAlign: "left",
              }}
            >
              Comment FALC protège et simplifie.
            </Text>

            <View style={styles.howSteps}>
              {HOW_STEPS.map((step, index) => (
                <View
                  key={step.number}
                  style={[
                    styles.howRow,
                    index > 0
                      ? {
                          borderTopColor: tokens.isHighContrast
                            ? "rgba(255,255,255,0.35)"
                            : "rgba(255,255,255,0.14)",
                          borderTopWidth: 1,
                        }
                      : null,
                  ]}
                >
                  <Text
                    style={{
                      color: "#F9F9F6",
                      fontFamily: tokens.fonts.monoMedium,
                      fontSize: monoSmallSize,
                      letterSpacing: tokens.isDysMode
                        ? tokens.letterSpacing
                        : 1.0,
                      lineHeight: lineHeightFor(monoSmallSize, tokens),
                      minWidth: 32,
                      textAlign: "left",
                    }}
                  >
                    {step.number}
                  </Text>
                  <View style={styles.howRowBody}>
                    <Text
                      style={{
                        color: "#F9F9F6",
                        fontFamily: tokens.fonts.bodyBold,
                        fontSize: tokens.baseFontSize,
                        letterSpacing: tokens.letterSpacing,
                        lineHeight: lineHeightFor(tokens.baseFontSize, tokens),
                        textAlign: "left",
                      }}
                    >
                      {step.title}
                    </Text>
                    <Text
                      style={{
                        color: "#E2E5E2",
                        fontFamily: tokens.fonts.body,
                        fontSize: tokens.smallFontSize,
                        letterSpacing: tokens.letterSpacing,
                        lineHeight: lineHeightFor(tokens.smallFontSize, tokens),
                        textAlign: "left",
                      }}
                    >
                      {step.description}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <Text
          style={[
            styles.footer,
            {
              color: tokens.muted,
              fontFamily: tokens.fonts.body,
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
              fontFamily: tokens.fonts.body,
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
            fontFamily: tokens.fonts.mono,
            fontSize: monoSmallSize,
            fontVariant: ["tabular-nums"],
            letterSpacing: tokens.isDysMode ? tokens.letterSpacing : 0.4,
            lineHeight: lineHeightFor(monoSmallSize, tokens),
            textAlign: "right",
          }}
        >
          {pastedText.length} caractères
        </Text>

        <View style={styles.sheetActions}>
          <LucisPillButton
            variant="secondary"
            label="Annuler"
            prefs={prefs}
            haptic="selection"
            onPress={() => {
              setPasteVisible(false);
              setPastedText("");
            }}
            accessibilityLabel="Annuler"
            style={styles.sheetButton}
          />

          <LucisPillButton
            variant="primary"
            label="Traduire ce texte"
            prefs={prefs}
            disabled={pastedText.trim().length === 0}
            haptic="light"
            onPress={handlePasteSubmit}
            accessibilityLabel="Traduire ce texte"
            accessibilityState={{
              disabled: pastedText.trim().length === 0,
            }}
            style={styles.sheetButton}
          />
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
    gap: 24,
    width: "100%",
    alignSelf: "center",
  },
  headerPill: {
    minHeight: LARGE_TOUCH_TARGET,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  headerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
  },
  statusPill: {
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
  heroRowDesktop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 32,
  },
  heroColumn: {
    gap: 14,
  },
  heroLeftMobile: {
    gap: 14,
  },
  heroLeftDesktop: {
    flex: 1.15,
    gap: 14,
  },
  heroRightDesktop: {
    flex: 0.85,
    flexShrink: 1,
  },
  lockLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  actionDeck: {
    gap: 10,
  },
  secondaryRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  hint: {
    fontStyle: "italic",
    textAlign: "left",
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
  previewCard: {
    borderRadius: 26,
  },
  previewContent: {
    padding: 0,
    borderRadius: 26,
    overflow: "hidden",
  },
  previewInner: {
    borderRadius: 26,
    overflow: "hidden",
    padding: 20,
    gap: 12,
  },
  previewTopRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  previewStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  previewScoreRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  previewScoreText: {
    flex: 1,
    flexShrink: 1,
    gap: 1,
  },
  previewChecklist: {
    gap: 8,
  },
  previewCheckRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  previewCheckCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  previewFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  previewArrowBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  arrowUpRight: {
    transform: [{ rotate: "45deg" }],
  },
  valueStrip: {
    flexDirection: "row",
    alignItems: "stretch",
    paddingTop: 18,
  },
  valueItem: {
    flex: 1,
    flexShrink: 1,
    gap: 4,
  },
  airlockCard: {
    borderRadius: 20,
    padding: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  airlockIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  airlockBody: {
    flex: 1,
    flexShrink: 1,
    gap: 4,
  },
  section: {
    gap: 12,
  },
  sampleList: {
    gap: 12,
  },
  sampleListDesktop: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  sampleCard: {
    minHeight: LARGE_TOUCH_TARGET,
    borderRadius: 18,
  },
  sampleCardDesktop: {
    flexBasis: "48%",
    flexGrow: 1,
  },
  sampleContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
  },
  sampleBody: {
    flex: 1,
    flexShrink: 1,
    gap: 4,
  },
  sampleArrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  howBand: {
    borderRadius: 24,
    padding: 26,
    gap: 16,
  },
  howSteps: {
    gap: 0,
  },
  howRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 12,
  },
  howRowBody: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  footer: {
    textAlign: "left",
    marginTop: 4,
  },
  textArea: {
    minHeight: 180,
    borderRadius: 16,
    padding: 12,
    textAlign: "left",
  },
  sheetActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  sheetButton: {
    flexBasis: 150,
    flexGrow: 1,
  },
});
