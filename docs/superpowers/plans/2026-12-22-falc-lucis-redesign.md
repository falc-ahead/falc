# FALC × Lucis Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign FALC end-to-end (Expo mobile/web app, printable PDF, Expo icons, GitHub brand assets, and README) using the authentic Lucis-inspired alabaster & charcoal-ink editorial design system while preserving WCAG AAA contrast, Dyslexia mode, High Contrast mode, and offline zero-storage guarantees.

**Architecture:** Cross-platform design system built on pure TypeScript Lucis AAA theme tokens (`apps/mobile/src/theme.ts`), 9 offline-bundled Google Fonts loaded non-blockingly via `expo-font` (`apps/mobile/src/fonts.ts`), and `react-native-svg` primitives for the original folded-`F` monogram, pastel crosshair score aura, and circular mini-gauges. All screens adapt responsively between mobile (`390×844`) and desktop web (`>= 820px`), while `pdf.ts` mirrors the exact Lucis palette and inline SVG wordmark with full XSS escaping.

**Tech Stack:** Expo SDK 58 (`~58.1.1`), React Native `0.88.1`, React `19.3.0`, `expo-font ~58.0.12`, `react-native-svg 15.16.0`, TypeScript strict, Node `tsx --test`.

**Spec:** `docs/superpowers/specs/2026-12-22-falc-lucis-redesign-design.md`

## Global Constraints

- Light palette (Lucis FALC AAA): `bg: "#F9F9F6"`, `surface: "#FFFFFF"`, `surfaceMuted: "#F4F3EC"`, `surfaceSand: "#F4F3EC"`, `surfaceLavender: "#EEECF9"`, `surfaceBlush: "#F9EFEF"`, `surfaceSage: "#E7F2EE"`, `text: "#151918"`, `muted: "#494F4E"`, `primary: "#151918"`, `primarySoft: "#F4F3EC"`, `primaryText: "#FFFFFF"`, `border: "#E4E6E9"`, `borderStrong: "#C9CBC8"`, `controlBorder: "#5F6664"`, `successBg: "#E6F3EB"`, `successText: "#15522F"`, `warnBg: "#FBF2DF"`, `warnText: "#7A3B00"`, `dangerBg: "#FCEAEA"`, `dangerText: "#8C1D1D"`.
- High Contrast palette: `bg: "#000000"`, `surface: "#111111"`, `surfaceMuted: "#1C1C1C"`, `surfaceSand: "#141414"`, `surfaceLavender: "#141414"`, `surfaceBlush: "#141414"`, `surfaceSage: "#141414"`, `text: "#FFFFFF"`, `muted: "#E5E7EB"`, `primary: "#FACC15"`, `primarySoft: "#2A2400"`, `primaryText: "#000000"`, `border: "#FFFFFF"`, `borderStrong: "#FFFFFF"`, `controlBorder: "#FFFFFF"`, `successBg: "#052E16"`, `successText: "#BBF7D0"`, `warnBg: "#451A03"`, `warnText: "#FDE68A"`, `dangerBg: "#450A0A"`, `dangerText: "#FECACA"`, `borderWidth: 2`, `elevationEnabled: false`, `auraEnabled: false`.
- Offline fonts bundled as `.ttf` inside `apps/mobile/assets/fonts/` — zero runtime CDN requests.
- Display fonts (`Newsreader_400Regular`, `Newsreader_500Medium`) MUST switch to `InstrumentSans_600SemiBold` when `prefs.dysMode === true`.
- `apps/mobile/src/theme.ts` and `apps/mobile/src/utils/pdf.ts` MUST have zero `react-native` imports so `npx tsx --test` runs directly in Node.
- Every text pairing clears WCAG AAA (`>= 7:1`) across all light surfaces (`bg`, `surface`, `surfaceMuted`, `primarySoft`, `surfaceSand`, `surfaceLavender`, `surfaceBlush`, `surfaceSage`) and high contrast (`bg`, `surface`). `controlBorder` clears WCAG 1.4.11 (`>= 3:1`) against every surface.
- Preserve touch targets (`MIN_TOUCH_TARGET = 48`, `LARGE_TOUCH_TARGET = 56`, `CHECKBOX_TOUCH_TARGET = 52`), reduced-motion support, and full XSS escaping in `pdf.ts`.
- Never copy proprietary Lucis fonts, logos, or medical images.
- Do not modify `packages/core`, `apps/api`, or `eval`.

## Review Focus

1. `dysMode: true` disables serif display fonts (`tokens.fonts.display === "InstrumentSans_600SemiBold"` and `tokens.fonts.displayMedium === "InstrumentSans_600SemiBold"`) while keeping `letterSpacing >= 1.2`, heading line-height ratio `1.45`, and body `lineHeightMultiplier >= 1.7`.
2. All 8 light surfaces (`bg`, `surface`, `surfaceMuted`, `primarySoft`, `surfaceSand`, `surfaceLavender`, `surfaceBlush`, `surfaceSage`) clear WCAG AAA (`>= 7:1`) with `text`, `muted`, and `primary`, and clear WCAG 1.4.11 (`>= 3:1`) with `controlBorder` (checked in `mobile-utils.test.ts`).
3. High Contrast mode sets `auraEnabled: false`, `elevationEnabled: false`, `borderWidth: 2`, and both `getCardShadow(tokens)` and `getPillShadow(tokens)` return `{}`.
4. `buildFalcPrintHtml()` escapes every HTML metacharacter in all dynamic fields (including title, sender, summary, sections, actions, deadlines, contacts, requiredDocs, glossary, disclaimer), embeds the safe static inline SVG `falc` monogram, uses Lucis tokens (`#F9F9F6`, `#151918`, `#F4F3EC`), and resets `html, body { background: #FFFFFF; }` under `@media print`.
5. `useFalcFonts()` is non-blocking: `App` renders immediately with fallback system typography while fonts load and never throws or stays blank if a font fails to load.

---

### Task 1: Offline Fonts, SVG Dependency & Lucis AAA Theme Tokens

**Files:**
- Modify: `apps/mobile/package.json`
- Create: 9 `.ttf` files under `apps/mobile/assets/fonts/`
- Create: `apps/mobile/src/fonts.ts`
- Modify: `apps/mobile/src/theme.ts`
- Modify: `apps/mobile/test/mobile-utils.test.ts`

**Interfaces:**
- Produces in `apps/mobile/src/fonts.ts`:
  - `export const FALC_FONT_MAP: Record<string, number>` (keys: `Newsreader_400Regular`, `Newsreader_500Medium`, `InstrumentSans_400Regular`, `InstrumentSans_500Medium`, `InstrumentSans_600SemiBold`, `InstrumentSans_700Bold`, `IBMPlexMono_400Regular`, `IBMPlexMono_500Medium`, `IBMPlexMono_600SemiBold`)
  - `export function useFalcFonts(): { loaded: boolean; error: Error | null }`
- Produces in `apps/mobile/src/theme.ts` (zero `react-native` imports):
  - `ThemePalette` adds `surfaceSand`, `surfaceLavender`, `surfaceBlush`, `surfaceSage`
  - `export interface ThemeFonts { display: string; displayMedium: string; body: string; bodyMedium: string; bodySemiBold: string; bodyBold: string; mono: string; monoMedium: string; monoSemiBold: string; }`
  - `ThemeTokens` adds `fonts: ThemeFonts` and `auraEnabled: boolean`
  - `export function getPillShadow(tokens: ThemeTokens): CardShadowStyle`

- [ ] **Step 1: Add dependencies and download 9 offline TTF font files**
  Add `"expo-font": "~58.0.12"` and `"react-native-svg": "15.16.0"` to `apps/mobile/package.json`, run `npm install` from the worktree root, and download each `.ttf` into `apps/mobile/assets/fonts/`:
  - `IBMPlexMono-Regular.ttf` ← `https://fonts.gstatic.com/s/ibmplexmono/v23/-F63fjptAgt5VM-kVkqdyU8n5ig.ttf`
  - `IBMPlexMono-Medium.ttf` ← `https://fonts.gstatic.com/s/ibmplexmono/v23/-F6qfjptAgt5VM-kVkqdyU8n3twJ8lc.ttf`
  - `IBMPlexMono-SemiBold.ttf` ← `https://fonts.gstatic.com/s/ibmplexmono/v23/-F6qfjptAgt5VM-kVkqdyU8n3vAO8lc.ttf`
  - `InstrumentSans-Regular.ttf` ← `https://fonts.gstatic.com/s/instrumentsans/v4/pximypc9vsFDm051Uf6KVwgkfoSxQ0GsQv8ToedPibnr-yp2JGEJOH9npSTF-Qf1.ttf`
  - `InstrumentSans-Medium.ttf` ← `https://fonts.gstatic.com/s/instrumentsans/v4/pximypc9vsFDm051Uf6KVwgkfoSxQ0GsQv8ToedPibnr-yp2JGEJOH9npST3-Qf1.ttf`
  - `InstrumentSans-SemiBold.ttf` ← `https://fonts.gstatic.com/s/instrumentsans/v4/pximypc9vsFDm051Uf6KVwgkfoSxQ0GsQv8ToedPibnr-yp2JGEJOH9npSQb_gf1.ttf`
  - `InstrumentSans-Bold.ttf` ← `https://fonts.gstatic.com/s/instrumentsans/v4/pximypc9vsFDm051Uf6KVwgkfoSxQ0GsQv8ToedPibnr-yp2JGEJOH9npSQi_gf1.ttf`
  - `Newsreader-Regular.ttf` ← `https://fonts.gstatic.com/s/newsreader/v26/cY9qfjOCX1hbuyalUrK49dLac06G1ZGsZBtoBCzBDXXD9JVF438weI_ADA.ttf`
  - `Newsreader-Medium.ttf` ← `https://fonts.gstatic.com/s/newsreader/v26/cY9qfjOCX1hbuyalUrK49dLac06G1ZGsZBtoBCzBDXXD9JVF438wSo_ADA.ttf`
  Verify all 9 files exist and are valid non-empty TTF files (`> 10 KB` each).

- [ ] **Step 2: Write the failing theme tests in `apps/mobile/test/mobile-utils.test.ts`**
  Update the `Calm Editorial Paper tokens` / `getCardShadow` / `getThemeTokens` assertions to test the Lucis FALC AAA palette verbatim, all 8 light surfaces (`bg`, `surface`, `surfaceMuted`, `primarySoft`, `surfaceSand`, `surfaceLavender`, `surfaceBlush`, `surfaceSage`) for WCAG AAA (`>= 7`) with `text`/`muted`/`primary` and WCAG 1.4.11 (`>= 3`) with `controlBorder`, `fonts.display` switching from `"Newsreader_400Regular"` to `"InstrumentSans_600SemiBold"` when `dysMode: true` (`displayMedium` likewise), `auraEnabled` (`true` in light, `false` in high contrast), and `getPillShadow(tokens)` (elevated in light, `{}` in high contrast). Also verify `buildFalcPrintHtml` test won't block Task 1 — leave `buildFalcPrintHtml`'s color assertions intact for Task 5 (temporarily update only the theme-token test block in Task 1; wait — `buildFalcPrintHtml` pulls `LIGHT_TOKENS` from `getThemeTokens()`, so update the 3 palette hex strings in `buildFalcPrintHtml` test? NO: keep Task 1's diff clean by updating only the `shares the ... palette` assertion to `#F9F9F6` / `#151918` or updating `pdf.ts` hex check cleanly in Task 5 — note the test checks `#F6F5F1`, `#143FAE`, `#111318`, which come from `LIGHT_TOKENS` in `pdf.ts`! So update that single test expectation to `#F9F9F6`, `#151918` and `#151918` when updating `theme.ts` so `test:mobile` passes cleanly in Task 1, and Task 5 will expand it with `#F4F3EC` and inline SVG assertions).

- [ ] **Step 3: Run `npm run test:mobile` to verify failure (RED)**
  Expected: FAIL on missing Lucis tokens, `fonts`, `auraEnabled`, and `getPillShadow`.

- [ ] **Step 4: Create `apps/mobile/src/fonts.ts` and update `apps/mobile/src/theme.ts`**
  - `fonts.ts`: import `useFonts` from `"expo-font"`, export `FALC_FONT_MAP` mapping the 9 exact keys to `require("../assets/fonts/<File>.ttf")`, and export `useFalcFonts(): { loaded: boolean; error: Error | null }` wrapping `useFonts(FALC_FONT_MAP)`. Never throw on error; return `{ loaded, error: error ?? null }`.
  - `theme.ts`: update `LIGHT_PALETTE` and `HIGH_CONTRAST_PALETTE` with every exact hex from Global Constraints; add `ThemeFonts`, `STANDARD_FONTS`, `DYS_FONTS` (display & displayMedium use `"InstrumentSans_600SemiBold"` in dys mode), `auraEnabled: !prefs.highContrast`, and `getPillShadow(tokens)` returning soft floating pill shadow (`shadowColor: "#151918"`, `shadowOffset: { width: 0, height: 10 }`, `shadowOpacity: 0.08`, `shadowRadius: 24`, `elevation: 4`) when `tokens.elevationEnabled`, else `{}`. Keep zero `react-native` imports. Update `getCardShadow(tokens)` to use `shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.04, shadowRadius: 16, elevation: 2` when `tokens.elevationEnabled`, else `{}`. Update `headingTracking` to tighten display headings cleanly (`-0.7` for `>= 28`, `-0.5` for `>= 22`, `-0.3` for `>= 18`, keeping `tokens.letterSpacing` in dys mode).

- [ ] **Step 5: Run verification (GREEN) and commit**
  Run: `npm run test:mobile && npm run typecheck`
  Expected: exit 0, all tests pass, zero TypeScript errors.
  Commit: `feat(mobile): add offline Lucis fonts, react-native-svg, and AAA theme tokens`

---

### Task 2: Brand Primitives & Lucis Score Visualization

**Files:**
- Create: `apps/mobile/src/components/FalcLogo.tsx`
- Create: `apps/mobile/src/components/LucisPillButton.tsx`
- Modify: `apps/mobile/src/components/ScoreBadge.tsx`

**Interfaces:**
- Consumes from Task 1: `getThemeTokens`, `getCardShadow`, `getPillShadow`, `headingLineHeightFor`, `headingTracking`, `lineHeightFor`, `MIN_TOUCH_TARGET`, `LARGE_TOUCH_TARGET`, `AccessibilityPrefs`, `ThemeTokens`.
- Produces:
  - `FalcLogo.tsx`:
    - `export function FalcMonogram(props: { size?: number; color: string }): JSX.Element`
    - `export function FalcLogo(props: { prefs: AccessibilityPrefs; size?: "sm" | "md" | "lg"; tone?: "auto" | "light" | "dark" }): JSX.Element`
  - `LucisPillButton.tsx`:
    - `export interface LucisPillButtonProps { variant?: "primary" | "secondary"; label: string; subtitle?: string; icon?: ComponentProps<typeof Ionicons>["name"]; prefs: AccessibilityPrefs; disabled?: boolean; loading?: boolean; haptic?: PressableScaleHaptic; tone?: "default" | "warn"; onPress?: () => void; accessibilityLabel?: string; accessibilityHint?: string; accessibilityState?: AccessibilityState; style?: StyleProp<ViewStyle>; }`
    - `export function LucisPillButton(props: LucisPillButtonProps): JSX.Element`
  - `ScoreBadge.tsx`: keeps existing `ScoreBadge({ result, prefs })` signature unchanged.

- [ ] **Step 1: Implement `apps/mobile/src/components/FalcLogo.tsx`**
  - `FalcMonogram`: `react-native-svg` `<Svg width={size} height={size} viewBox="0 0 60 60" fill="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no">` with `<G transform="skewX(-10) translate(11, 0)">` containing the original tilted `F` body `<Path d="M9 5H37.5V15.5H21.5V25.5H38.5L36 35.5H21.5V54H8.5L9 5Z" fill={color} />` and folded-corner notch `<Path d="M40.5 5L49.5 14H40.5V5Z" fill={color} />`.
  - `FalcLogo`: horizontal row pairing `FalcMonogram` and lowercase `"falc"` text in `tokens.fonts.display` (tracking `-0.6` when not dys mode, sizes: `sm` monogram 20 / word 22, `md` 28 / 30, `lg` 38 / 40). `tone`: `"auto"` uses `tokens.text`, `"light"` uses `"#F9F9F6"`, `"dark"` uses `"#151918"`. Set `accessibilityRole="header"` when `size === "lg"`.

- [ ] **Step 2: Implement `apps/mobile/src/components/LucisPillButton.tsx`**
  - Built on `PressableScale` with `borderRadius: 999`.
  - `variant === "primary"`: solid `tokens.primary` fill (or `tokens.warnBg` with `tokens.warnText` border when `tone === "warn"`), `tokens.primaryText` text, optional `subtitle` in `tokens.fonts.mono` (uppercase, small), and signature circular badge (`38×38` if subtitle else `32×32`) on the right (`backgroundColor: tokens.primaryText`, icon color `tokens.primary` — or inverted for `tone === "warn"`). When `loading` is true, render `ActivityIndicator` inside the circular badge. Default icon if omitted on primary: `"arrow-forward"`.
  - `variant === "secondary"`: `tokens.surface` fill, `tokens.controlBorder` border (`tokens.borderWidth`), `tokens.text` label in `tokens.fonts.bodySemiBold`, optional leading icon in `tokens.text`, `getCardShadow(tokens)`.
  - Enforce `minHeight: subtitle ? LARGE_TOUCH_TARGET : MIN_TOUCH_TARGET` (`LARGE_TOUCH_TARGET` for primary).

- [ ] **Step 3: Redesign `apps/mobile/src/components/ScoreBadge.tsx`**
  - White rounded card (`borderRadius: 22`, `tokens.surface`, `tokens.border`, `getCardShadow(tokens)`).
  - Inside: rounded aura panel (`borderRadius: 16`, `#FDFDFC` in light / `tokens.surfaceSand` in high contrast, `overflow: "hidden"`). When `tokens.auraEnabled`: render a `react-native-svg` background `<Svg style={StyleSheet.absoluteFill} viewBox="0 0 360 120" preserveAspectRatio="xMidYMid slice">` with `<Defs>` soft `RadialGradient` stops (`#F776BA` rose, `#FDBE94` peach, `#8F7CF0` lavender, `#A8E6CF` mint at controlled AAA opacity `0.38` max so `tokens.text` stays ≥ 7:1 everywhere!), a crosshair `+` `<Pattern>` grid (`width="22" height="22"`), and a delicate dotted bezier curve. When `!tokens.auraEnabled` (high contrast), omit the aura/crosshair completely.
  - Mono eyebrow `QUALITÉ FALC · AUDIT LOCAL` (`tokens.fonts.mono`, uppercase), giant tabular numeral (`score`, `tokens.fonts.body`, `fontSize: tokens.headingFontSize + 20`) + `/100`, status pill (`Conforme FALC` / `À relire` / `Insuffisant` with crisp AAA bg/text & border), PII pill (`shield-checkmark` + count phrasing preserved verbatim), explicit accessible progress bar (`height: 6`, rounded pill track), and optional refined-score pill (`Score initial : ... → après correction automatique : ...`).
  - Bottom 3 mini-cards in a responsive wrapping row (`flexWrap: "wrap"`), each with a `26×26` circular SVG ring (`react-native-svg` `<Circle>` with `strokeDasharray` / `strokeDashoffset`):
    1. **Clarté** (`finalScore%`)
    2. **Dates / €** (compute preserved ratio from `result.finalAudit.stats`: if `datesFoundInSource + amountsFoundInSource === 0`, show `100%`, else `Math.round(((datesPreserved + amountsPreserved) / (datesFoundInSource + amountsFoundInSource)) * 100)%`)
    3. **Fuite PII** (`piiLeaks === 0` → `100%` ring & `"0"` value; else `0%` ring & `String(piiLeaks)` in `dangerText`)
  - Keep the outer card `accessible` with the complete `spokenLabel`.

- [ ] **Step 4: Run verification and commit**
  Run: `npm run typecheck && npm run test:mobile`
  Expected: exit 0, zero TypeScript errors, all unit tests pass.
  Commit: `feat(mobile): add FalcLogo, LucisPillButton, and Lucis aura ScoreBadge`

---

### Task 3: Shared Controls Redesign (Lucis Aesthetic)

**Files:**
- Modify: `apps/mobile/src/components/AccessibilityBar.tsx`
- Modify: `apps/mobile/src/components/SegmentedTabs.tsx`
- Modify: `apps/mobile/src/components/ActionChecklist.tsx`
- Modify: `apps/mobile/src/components/BottomSheet.tsx`
- Modify: `apps/mobile/src/components/TranslationLoader.tsx`

**Interfaces:**
- Consumes `ThemeTokens.fonts`, `surfaceSand`, `getPillShadow`, `getCardShadow` from Task 1.
- Preserves all existing exported props and accessibility roles/labels verbatim.

- [ ] **Step 1: Update `AccessibilityBar.tsx`**
  - Apply `tokens.fonts.bodyBold` / `bodySemiBold` / `body` / `mono` to `AccessibilityTrigger` and `AccessibilityBar`.
  - Give `AccessibilityTrigger` `getPillShadow(tokens)` and crisp pill styling (`borderRadius: 999`, `borderColor: tokens.controlBorder`).
  - Use `tokens.surfaceSand` as the unselected card surface inside the sheet, `tokens.primary` / `tokens.primaryText` for active scale/speech pills, `tokens.fonts.display` for the inline header if shown, and `tokens.fonts.mono` for the active-prefs badge summary. Keep `accessibilityLabel="Réglages d'accessibilité"` and all radio/switch semantics intact.

- [ ] **Step 2: Update `SegmentedTabs.tsx`**
  - Switch track to full pill (`borderRadius: 999`, `backgroundColor: tokens.surfaceSand`, `borderColor: tokens.border`).
  - Switch moving indicator pill to `borderRadius: 999`, `backgroundColor: tokens.surface`, `borderColor: tokens.controlBorder`, keeping Reanimated layout measurement and wrapping behavior unchanged.
  - Label typography: `tokens.fonts.bodySemiBold`, active color `tokens.text`, inactive color `tokens.muted`. Count badge: `tokens.fonts.monoMedium`, `borderRadius: 999`, `backgroundColor: tokens.primary`, `color: tokens.primaryText`.

- [ ] **Step 3: Update `ActionChecklist.tsx`**
  - Progress card styled in `tokens.surfaceSand` (`borderRadius: 18`), tabular counter in `tokens.fonts.bodySemiBold`, slim rounded pill track (`height: 8`), `allDone` completion banner in `tokens.successBg` / `tokens.successText`.
  - Checklist rows: `borderRadius: 18`, `tokens.surface` (or `tokens.successBg` when checked), rounded square checkbox (`borderRadius: 8`), action label in `tokens.fonts.bodySemiBold`, metadata lines (`Échéance`, `Contact`, `Documents`) in `tokens.fonts.mono` (`tokens.smallFontSize - 1` clamped `>= 12`). Keep controlled/uncontrolled state and signature reset logic untouched.

- [ ] **Step 4: Update `BottomSheet.tsx` and `TranslationLoader.tsx`**
  - `BottomSheet.tsx`: title in `tokens.fonts.display`, subtitle in `tokens.fonts.body`, circular close button with `tokens.controlBorder`, sheet surface `tokens.surface`, grabber `tokens.borderStrong`. Do NOT alter RNGH pan/dismiss physics, `reducedMotion`, or `Modal` stacking.
  - `TranslationLoader.tsx`: add uppercase mono eyebrow `TRAITEMENT EN COURS`, serif title (`tokens.fonts.display`), numbered pill step badges (`01`, `02`, `03`, `04` in `tokens.fonts.monoMedium`), checkmark icon when done, active row highlighted in `tokens.surfaceSand`.

- [ ] **Step 5: Run verification and commit**
  Run: `npm run typecheck && npm run test:mobile`
  Expected: exit 0.
  Commit: `feat(mobile): restyle shared controls in Lucis editorial aesthetic`

---

### Task 4: Screens Redesign — Mobile & Responsive Desktop Web

**Files:**
- Modify: `apps/mobile/App.tsx`
- Modify: `apps/mobile/src/screens/HomeScreen.tsx`
- Modify: `apps/mobile/src/screens/ResultScreen.tsx`

**Interfaces:**
- Consumes `useFalcFonts` (Task 1), `FalcLogo` / `LucisPillButton` / `ScoreBadge` (Task 2), redesigned shared controls (Task 3).
- Keeps all existing props, offline fallback, camera/document/paste flows, PII switch, audio toggle, PDF export trigger, and zero-storage guarantees unchanged.

- [ ] **Step 1: Wire non-blocking fonts in `apps/mobile/App.tsx`**
  Call `useFalcFonts()` at the top of `App()` without blocking render (`ResultScreen` and `HomeScreen` render immediately even while fonts load or if loading errors). `syncWebThemeColor(tokens.bg, tokens.isHighContrast)` already reflects `#F9F9F6` / `#000000`.

- [ ] **Step 2: Redesign `apps/mobile/src/screens/HomeScreen.tsx`**
  - Use `useWindowDimensions()` to detect `isDesktop = width >= 820`. Container `maxWidth: isDesktop ? 1060 : 860`.
  - **Floating pill header**: `borderRadius: 999`, `backgroundColor: tokens.surface`, `borderColor: tokens.border`, `borderWidth: tokens.borderWidth`, `getPillShadow(tokens)`. Left: `<FalcLogo prefs={prefs} size="sm" />`. Right: mono status pill (`Live Mistral` / `Mode démo`) + `<AccessibilityTrigger />`.
  - **Hero & Actions**:
    - Mobile: stacked editorial serif hero (`tokens.fonts.display`, `"Comprenez vos courriers simplement."`), mono lock line (`ZÉRO DONNÉE STOCKÉE · EN MÉMOIRE`), `<LucisPillButton variant="primary" label="Prendre en photo" subtitle="Appareil photo" icon="camera-outline" />`, dual `<LucisPillButton variant="secondary" />` (`Importer PDF / Image`, `Coller un texte`).
    - Desktop (`isDesktop`): 2-column hero row (`flexDirection: "row"`, `alignItems: "center"`, `gap: 32`) with headline + actions on the left (`flex: 1.15`) and a tappable floating Lucis preview card on the right (`flex: 0.85`) showcasing `SAMPLE_LETTERS[0]` (*Rembourser un trop-perçu de 1 250,00 €*, `CAF du Rhône`, compact Score SVG aura `100/100 Conforme`, and 2 mini checklist rows — tapping launches `handleSample(SAMPLE_LETTERS[0].id, SAMPLE_LETTERS[0].label)`). Below the hero on desktop, render a clean 3-column hairline value strip (`Zéro stockage`, `Sas PII réversible local`, `Audit déterministe /100`).
  - **PII Airlock Card**: `backgroundColor: tokens.surfaceSand`, `borderRadius: 20`, circular white shield icon, `tokens.fonts.bodyBold` heading, `tokens.fonts.body` description, accessible `Switch`.
  - **4 Sample Letter Cards**: Lucis numbered tinted cards (`01 · CAF` → `tokens.surfaceSand`, `02 · MDPH` → `tokens.surfaceLavender`, `03 · MUTUELLE` → `tokens.surfaceBlush`, `04 · SANTÉ` → `tokens.surfaceSage`) with `borderRadius: 18`, `tokens.controlBorder`, mono eyebrow `01 · CAF`, `tokens.fonts.bodyBold` title, sender & description, and circular right arrow badge (`36×36`, `tokens.surface` fill, `tokens.controlBorder`, `↗` icon via `Ionicons` `arrow-up` rotated `45deg` or inline SVG). Keep 2-column wrapping grid on desktop (`isDesktop`).
  - **Dark Editorial How-It-Works Band** (shown at bottom of `HomeScreen` before footer when `isDesktop`): `borderRadius: 24`, `backgroundColor: tokens.isHighContrast ? tokens.surface : "#151918"`, `borderColor: tokens.isHighContrast ? "#FFFFFF" : "transparent"`, `borderWidth: tokens.isHighContrast ? 2 : 0`, light text `#F9F9F6`, serif title `"Comment FALC protège et simplifie."`, and 4 numbered rows (`01 Capturer`, `02 Masquer`, `03 Traduire & Auditer`, `04 Agir`).
  - **Paste BottomSheet**: keep `TextInput` `fontSize >= 17`, tabular mono character count, and Lucis pill `Annuler` / `Traduire ce texte` buttons.

- [ ] **Step 3: Redesign `apps/mobile/src/screens/ResultScreen.tsx`**
  - **Floating pill top bar**: pill container with `← Nouveau` outlined pill and `<AccessibilityTrigger />`.
  - Urgency & `0 donnée stockée` mono pills (`tokens.fonts.monoMedium`).
  - Editorial title in `tokens.fonts.display` (clean tracking/leading via `headingTracking` / `headingLineHeightFor`) and sender in `tokens.fonts.bodyMedium`.
  - Redesigned `<ScoreBadge result={result} prefs={prefs} />`.
  - **Audio controls**: `<LucisPillButton variant="primary" tone={speaking ? "warn" : "default"} label={speaking ? "Arrêter la lecture" : "Tout écouter"} icon={speaking ? "stop" : "volume-high-outline"} />` + outlined mono rate pill (`Voix lente` / `Voix normale`).
  - `<SegmentedTabs />` (pill track).
  - **Essentiel tab**: white Lucis cards (`borderRadius: 18`), `tokens.fonts.display` section headings, pill `Écouter` button (`borderRadius: 999`, `tokens.fonts.mono`).
  - **Mots tab**: single white Lucis card containing Lucis FAQ-style numbered glossary rows (`01`, `02`, `03` in `tokens.fonts.mono`, term in `tokens.fonts.display`, simple explanation in `tokens.fonts.body`, hairline dividers `borderBottomColor: tokens.border`).
  - **Original tab**: crisp `tokens.surfaceSand` card with mono eyebrow and monospace selectable text (`tokens.fonts.mono`).
  - **Final actions**: `<LucisPillButton variant="primary" label={exporting ? "Préparation du PDF…" : "Exporter en PDF"} subtitle={exporting ? "Un instant…" : "Imprimable et partageable"} loading={exporting} icon={Platform.OS === "web" ? "share-outline" : "print-outline"} />` + `<LucisPillButton variant="secondary" label="← Nouveau courrier" />` + calm disclaimer card in `tokens.surfaceSand`.

- [ ] **Step 4: Run full mobile verification and web export, then commit**
  Run: `npm run typecheck && npm run test:mobile && npm --workspace apps/mobile run export:web`
  Expected: exit 0 for all three commands.
  Commit: `feat(mobile): redesign HomeScreen and ResultScreen in Lucis aesthetic`

---

### Task 5: Printable PDF Export Redesign (`pdf.ts` + tests)

**Files:**
- Modify: `apps/mobile/src/utils/pdf.ts`
- Modify: `apps/mobile/test/mobile-utils.test.ts`

**Interfaces:**
- Consumes `DEFAULT_ACCESSIBILITY_PREFS`, `getThemeTokens` from `../theme` (zero `react-native` imports).
- Preserves `escapeHtml(str: string): string`, `buildFalcPrintHtml(result: TranslateResult): string`, and `exportFalcPdf(result: TranslateResult): Promise<void>` signatures verbatim.

- [ ] **Step 1: Update `buildFalcPrintHtml` tests in `apps/mobile/test/mobile-utils.test.ts` (RED)**
  Assert that `buildFalcPrintHtml`:
  - uses Lucis tokens `#F9F9F6`, `#151918`, `#F4F3EC`
  - includes the inline SVG folded-`F` brand monogram (`viewBox="0 0 60 60"`) and lowercase `falc` wordmark
  - renders printable square checkboxes (`action-checkbox`) on action items
  - keeps `html, body { background: #FFFFFF; }` inside `@media print`
  - keeps every XSS escaping test green.

- [ ] **Step 2: Run `npm run test:mobile` to verify failure (RED)**

- [ ] **Step 3: Update `apps/mobile/src/utils/pdf.ts`**
  - Update `PRINT_CSS` using `LIGHT_TOKENS`: alabaster `#F9F9F6` screen background, `#FFFFFF` inner printable card/header, `1.5px solid #151918` header bottom rule, editorial serif headings (`"Newsreader", Georgia, "Times New Roman", serif`), clean UI sans body (`"Instrument Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif`), mono pill badges (`"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace`), warm sand `#F4F3EC` action rows with printable square checkbox `<span class="action-checkbox" aria-hidden="true"></span>`, hairline glossary entries (`border-left: 2px solid #151918`), tabular score box (`Score FALC : X/100`), and `@media print` clean white reset.
  - Embed the exact static inline SVG folded-`F` monogram + lowercase `falc` wordmark in `<header>` (zero dynamic values interpolated into the SVG).
  - Keep every dynamic field wrapped in `escapeHtml()`.

- [ ] **Step 4: Run verification (GREEN) and commit**
  Run: `npm run test:mobile && npm run typecheck`
  Expected: exit 0, all tests pass.
  Commit: `feat(mobile): redesign printable FALC PDF export with Lucis styling`

---

### Task 6: Brand PNG Assets, Expo App Icons & README Refresh

**Files:**
- Create: `scripts/generate-brand-assets.mjs`
- Replace: `.github/assets/logo.png` (1024×1024)
- Replace: `.github/assets/banner.png` (1280×640)
- Create: `apps/mobile/assets/icon.png` (1024×1024)
- Create: `apps/mobile/assets/adaptive-icon.png` (1024×1024)
- Create: `apps/mobile/assets/splash-icon.png` (1024×1024)
- Create: `apps/mobile/assets/favicon.png` (64×64)
- Modify: `apps/mobile/app.json`
- Modify: `README.md`

**Interfaces:**
- Uses the exact Lucis FALC AAA palette (`#F9F9F6`, `#151918`, `#272D2B`, `#15522F`, `#F4F3EC`, soft radial pastel aura `#F776BA` / `#FDBE94` / `#8F7CF0` / `#A8E6CF`) and the original folded-`F` monogram SVG.
- Note: Do not install bloated npm packages into the repo for rasterization; inspect what is available locally (e.g., Playwright/Chromium/Edge headless, Orca browser, Python Pillow/Cairo, or pure Node script) and document the exact command in `scripts/generate-brand-assets.mjs`.

- [ ] **Step 1: Build `scripts/generate-brand-assets.mjs` and generate all 6 PNGs**
  - `.github/assets/logo.png` (1024×1024): `#151918` dark rounded squircle with subtle bottom-right pastel corner aura and crisp `#F9F9F6` folded-`F` monogram.
  - `.github/assets/banner.png` (1280×640): `#F9F9F6` alabaster canvas, `falc` serif lockup + mono eyebrow `FACILE À LIRE ET À COMPRENDRE`, serif headline `"Chaque courrier mérite d'être compris."`, 3 mono pills (`MISTRAL AI`, `SAS PII LOCAL`, `ZÉRO STOCKAGE`), right floating angled card with pastel crosshair `+` aura, `100/100 Conforme`, and 2 checklist steps.
  - `apps/mobile/assets/icon.png` (1024×1024): `#151918` full-bleed square (no transparent corners for iOS App Store) with subtle pastel corner aura and centered `#F9F9F6` folded-`F` monogram.
  - `apps/mobile/assets/adaptive-icon.png` (1024×1024): centered `#F9F9F6` folded-`F` monogram inside safe zone (66% center) on transparent background (paired with `backgroundColor: "#151918"`).
  - `apps/mobile/assets/splash-icon.png` (1024×1024): centered `#151918` folded-`F` monogram + subtle `falc` wordmark on `#F9F9F6`.
  - `apps/mobile/assets/favicon.png` (64×64): crisp rounded `#151918` tile with white folded-`F` monogram.

- [ ] **Step 2: Wire Expo icons in `apps/mobile/app.json` and refresh `README.md` badges**
  - `app.json`: add `"icon": "./assets/icon.png"`, `"splash": { "image": "./assets/splash-icon.png", "resizeMode": "contain", "backgroundColor": "#F9F9F6" }`, `android.adaptiveIcon: { "foregroundImage": "./assets/adaptive-icon.png", "backgroundColor": "#151918" }`, `web.favicon: "./assets/favicon.png"`.
  - `README.md`: replace badge hex colors (`143FAE` / `166534` / `111318`) with Lucis charcoal (`151918`), forest green (`15522F`), and `labelColor=272D2B`.

- [ ] **Step 3: Verify PNG dimensions, tests, typecheck & web export, then commit**
  Verify with Node script reading PNG IHDR dimensions (width, height, file size > 0) for all 6 PNGs, then run:
  `npm run typecheck && npm test && npm --workspace apps/mobile run export:web`
  Expected: all 6 PNG dimensions exact, exit 0 on typecheck, test, and web export.
  Commit: `chore(brand): generate Lucis FALC PNG assets, Expo icons, and refresh README`
