# Design Spec — Refonte FALC × Lucis

**Date:** 2026-12-22  
**Branch:** `cyZ-tech2/falc-lucis-redesign`  
**Status:** Approuvé (via prototypes interactifs HTML validés dans Orca)

## Intent & Why

Remplacer le thème actuel « Papier éditorial cobalt » (`#143FAE` sur `#F6F5F1`, typographie système sans-serif et logo bleu carré) par un système de design authentiquement inspiré de **Lucis** (`lucis.life/fr`) — fond albâtre calme, encre charbon, pilules noires à pastille circulaire fléchée, contraste typographique éditorial (`Newsreader` + `Instrument Sans` + `IBM Plex Mono`) et aura pastel irisé sur grille de repères `+` pour la carte de score FALC — tout en respectant strictement la promesse d'accessibilité **WCAG AAA (≥ 7:1)**, le **mode dyslexie**, le **contraste élevé** et la garantie **zéro stockage / hors-ligne**.

## Approaches Considered

1. **Habillage CSS Web uniquement** — *Rejeté* : fait diverger Expo Go (iOS / Android) de la version Web et laisse le PDF et les assets GitHub incohérents.
2. **Simple changement de palette avec polices système** — *Rejeté* : perd la signature typographique éditoriale (serif / sans / mono) et l'aura pastel de Lucis.
3. **Système de design cross-plateforme complet FALC × Lucis — *Retenu*** : polices Google Fonts libres embarquées localement en `.ttf` via `expo-font`, primitives vectorielles `react-native-svg` (monogramme `F` incliné à coin plié, aura pastel + grille `+`, jauges circulaires), palette calibrée **Direction B · Lucis FALC AAA**, mise en page responsive desktop, export PDF A4 assorti et génération d'assets PNG haute définition (logo, bannière README, icônes Expo et favicon).

## Goals, Non-Goals & Anti-Goals

- **Goals**
  - Unifier toute l'app (`HomeScreen`, `ResultScreen`, composants partagés, `BottomSheet`, `TranslationLoader`), l'export PDF (`pdf.ts`), les icônes Expo et le README autour du système FALC × Lucis.
  - Garantir **0 appel réseau externe** pour les polices (9 fichiers `.ttf` embarqués dans `apps/mobile/assets/fonts/`).
  - Maintenir **100 % des pairings texte en WCAG AAA (≥ 7:1)** sur les 8 surfaces claires et en mode contraste élevé, et `controlBorder` **≥ 3:1 (WCAG 1.4.11)** sur toutes les surfaces.
  - Créer des assets de marque 100 % originaux (monogramme `F` géométrique incliné à coin plié).
- **Non-Goals**
  - Aucune modification de la logique métier ni des tests dans `packages/core`, `apps/api` ou `eval`.
  - Aucun ajout de dépendance backend, télémétrie, stockage persistant ou CDN.
- **Anti-Goals**
  - Ne jamais copier de police propriétaire (`GT Alpina`, `ABC Diatype`), de logo ou d'image médicale de Lucis.
  - Ne jamais conserver de titre serif lorsque `dysMode === true`.
  - Ne jamais bloquer le premier rendu si une police tarde à charger ou échoue.
  - Ne jamais réintroduire d'ombre ou d'aura décorative en mode `highContrast === true`.

## Global Constraints (Binding Requirements)

- **Palette Light (Lucis FALC AAA)**
  - `bg`: `"#F9F9F6"`, `surface`: `"#FFFFFF"`, `surfaceMuted`: `"#F4F3EC"`
  - `surfaceSand`: `"#F4F3EC"`, `surfaceLavender`: `"#EEECF9"`, `surfaceBlush`: `"#F9EFEF"`, `surfaceSage`: `"#E7F2EE"`
  - `text`: `"#151918"` (16.81:1 sur `#F9F9F6`), `muted`: `"#494F4E"` (7.93:1 sur `#F9F9F6`, AAA sur toutes les surfaces claires)
  - `primary`: `"#151918"`, `primarySoft`: `"#F4F3EC"`, `primaryText`: `"#FFFFFF"`
  - `border`: `"#E4E6E9"`, `borderStrong`: `"#C9CBC8"`, `controlBorder`: `"#5F6664"` (5.57:1 sur `#F9F9F6`, ≥ 3:1 WCAG 1.4.11 sur toutes les surfaces claires)
  - `successBg`: `"#E6F3EB"`, `successText`: `"#15522F"` (8.06:1 AAA)
  - `warnBg`: `"#FBF2DF"`, `warnText`: `"#7A3B00"` (≥ 7:1 AAA)
  - `dangerBg`: `"#FCEAEA"`, `dangerText`: `"#8C1D1D"` (7.84:1 AAA)
- **Palette High Contrast**
  - `bg`: `"#000000"`, `surface`: `"#111111"`, `surfaceMuted`: `"#1C1C1C"`
  - `surfaceSand`, `surfaceLavender`, `surfaceBlush`, `surfaceSage`: `"#141414"`
  - `text`: `"#FFFFFF"`, `muted`: `"#E5E7EB"`
  - `primary`: `"#FACC15"`, `primarySoft`: `"#2A2400"`, `primaryText`: `"#000000"`
  - `border`, `borderStrong`, `controlBorder`: `"#FFFFFF"`
  - `successBg`: `"#052E16"`, `successText`: `"#BBF7D0"`
  - `warnBg`: `"#451A03"`, `warnText`: `"#FDE68A"`
  - `dangerBg`: `"#450A0A"`, `dangerText`: `"#FECACA"`
  - `borderWidth`: `2`, `elevationEnabled`: `false`, `auraEnabled`: `false`
- **Typographie hors-ligne (`apps/mobile/assets/fonts/`)**
  - Display : `Newsreader_400Regular`, `Newsreader_500Medium` — **bascule automatiquement sur `InstrumentSans_600SemiBold` quand `prefs.dysMode === true`**.
  - Body / UI : `InstrumentSans_400Regular`, `InstrumentSans_500Medium`, `InstrumentSans_600SemiBold`, `InstrumentSans_700Bold`.
  - Mono / eyebrows / badges / indices : `IBMPlexMono_400Regular`, `IBMPlexMono_500Medium`, `IBMPlexMono_600SemiBold`.
- **Accessibilité & Architecture de test**
  - `apps/mobile/src/theme.ts` et `apps/mobile/src/utils/pdf.ts` doivent rester **sans aucun import `react-native`** (tests Node via `tsx --test`).
  - Cibles tactiles conservées (`MIN_TOUCH_TARGET = 48`, `LARGE_TOUCH_TARGET = 56`, `CHECKBOX_TOUCH_TARGET = 52`), support `reducedMotion` et échappement XSS intégral dans `pdf.ts`.
  - `packages/core`, `apps/api` et `eval` restent inchangés.

## Architecture & File Map

1. **Task 1 — Polices hors-ligne, SVG & Tokens (`theme.ts`, `fonts.ts`, `package.json`, `assets/fonts/*.ttf`, `mobile-utils.test.ts`)**
2. **Task 2 — Primitives de marque & Score (`FalcLogo.tsx`, `LucisPillButton.tsx`, `ScoreBadge.tsx`)**
3. **Task 3 — Composants partagés (`AccessibilityBar.tsx`, `SegmentedTabs.tsx`, `ActionChecklist.tsx`, `BottomSheet.tsx`, `TranslationLoader.tsx`)**
4. **Task 4 — Écrans & Web Desktop (`App.tsx`, `HomeScreen.tsx`, `ResultScreen.tsx`)**
5. **Task 5 — Export PDF imprimable (`pdf.ts`, `mobile-utils.test.ts`)**
6. **Task 6 — Assets PNG de marque, icônes Expo & README (`scripts/generate-brand-assets.mjs`, `.github/assets/*.png`, `apps/mobile/assets/*.png`, `apps/mobile/app.json`, `README.md`)**

## Left to the Builder

- Choix de l'outil local de rastérisation PNG en Task 6 (navigateur headless / script Node autonome selon ce qui est disponible localement) tant que chaque PNG respecte exactement les dimensions demandées et reste visuellement net et conforme aux prototypes.
- Ajustements fins de marges et de césure sur petits téléphones (`390×844`) et tablettes/desktop (`>= 820px`), à condition de préserver tous les contrastes AAA et les cibles tactiles minimales.
