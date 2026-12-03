<p align="center">
  <img src=".github/assets/banner.png" alt="FALC — Chaque courrier mérite d'être compris." width="100%">
</p>

<h1 align="center">FALC</h1>

<p align="center">
  <strong>Facile à Lire et à Comprendre — pour tous</strong><br>
  <em>Chaque courrier mérite d'être compris, sans jamais stocker vos données.</em>
</p>

<p align="center">
  <img alt="Mistral AI" src="https://img.shields.io/badge/AI-Mistral-143FAE?style=flat-square&logo=mistralai&logoColor=white&labelColor=111318">
  <img alt="Zéro stockage" src="https://img.shields.io/badge/privacy-z%C3%A9ro%20stockage-166534?style=flat-square&labelColor=111318">
  <img alt="Expo" src="https://img.shields.io/badge/app-iOS%20%C2%B7%20Android%20%C2%B7%20Web-143FAE?style=flat-square&logo=expo&logoColor=white&labelColor=111318">
  <img alt="Tests" src="https://img.shields.io/badge/tests-180%20passing-166534?style=flat-square&labelColor=111318">
</p>

---

> Assistant d'accessibilité administrative **zero-storage**, avec sas PII local et auditeur FALC déterministe intégré.

## À propos

Pour une personne dyslexique, aphasique, allophone, senior ou en situation de handicap cognitif, un courrier CAF, MDPH, CPAM ou bancaire peut vite devenir illisible — et faire manquer une date limite ou un droit essentiel.

FALC transforme instantanément n'importe quel courrier en fiche claire conforme aux règles **Facile à Lire et à Comprendre** : résumé direct, étapes datées à cocher, glossaire des sigles, lecture vocale et export PDF imprimable.

Tout reste en mémoire le temps de la session : aucune base de données, aucun document enregistré, aucune donnée personnelle envoyée au modèle.

## Comment ça marche

→ **Capturer** — Photographiez un courrier, importez un PDF, collez un texte ou lancez l'un des 4 exemples hors-ligne.  
→ **Protéger** — Le sas local masque noms, NIR, IBAN, e-mails, téléphones et dossiers avant tout appel réseau, puis les restaure localement.  
→ **Traduire & Auditer** — OCR + rédaction structurée via Mistral AI, contrôlée en local sur 100 points (longueur des phrases, dates, montants, sigles, zéro fuite PII) avec auto-correction bornée à une passe.  
→ **Agir** — Consultez l'essentiel, cochez vos démarches par échéance, écoutez à voix lente ou imprimez la fiche.

> *FALC est une aide à la compréhension : conservez toujours votre courrier original.*

## Propulsé par

| Technologie | Rôle |
|---|---|
| [Mistral OCR](https://mistral.ai) | Lecture des photos et PDF (`mistral-ocr-latest`) |
| [Mistral Small](https://mistral.ai) | Rédaction FALC structurée en JSON (`mistral-small-latest`) |
| [Core TypeScript](packages/core) | Sas PII réversible et auditeur FALC déterministe (`0–100`) |
| [Expo · React Native](apps/mobile) | Application iOS, Android (Expo Go SDK 58) et Web accessible |

## Démarrage rapide

```bash
git clone https://github.com/falc-ahead/falc.git
cd falc
npm install
```

Lancez ensuite l'API puis l'application dans deux terminaux :

```bash
npm run dev:api      # API zero-storage sur http://localhost:3001 (mode démo sans clé)
npm run dev:mobile   # QR code Expo Go (iOS / Android) ou W pour la version Web
```

Pour activer le mode **live** avec OCR et traduction sur vos propres courriers, copiez `.env.example` vers `.env` et renseignez `MISTRAL_API_KEY`.

```bash
npm test             # 180 tests (core · api · mobile · eval)
npm run typecheck    # TypeScript strict, zéro erreur
npm run eval         # Banc d'évaluation sur 12 courriers français
```
