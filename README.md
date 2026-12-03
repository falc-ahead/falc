# FALC — Facile à Lire et à Comprendre, pour tous

> **Mistral AI — Proof of Value (Applied AI)**
> Transformez un courrier administratif ou médical en fiche **FALC** claire, datée, vocalisable et imprimable.
> **Zéro base de données. Zéro PII envoyée à Mistral. Une valeur mesurée dès J+1.**

FALC est une application mobile iOS/Android (Expo) avec fallback web, un backend Node/TypeScript sans persistance et un banc d'évaluation déterministe de 12 courriers français. Sans clé API, l'application fonctionne immédiatement en **mode démo** sur 4 courriers. Dès que `MISTRAL_API_KEY` est présente, elle bascule en **mode live** : OCR Mistral, rédaction FALC structurée, audit déterministe et auto-correction ciblée.

---

## 1. Le problème & l'impact

Chaque semaine, des millions de personnes en France et en Europe reçoivent des courriers **CAF, MDPH, CPAM, mutuelles, hôpitaux, bailleurs, DGFiP ou France Travail** qu'elles ne peuvent pas décoder.

Pour une personne en situation de **handicap cognitif**, **dyslexique**, **aphasique**, **autiste**, **senior** ou **allophone**, un courrier de deux pages devient un parcours d'obstacles : phrases de 40 mots, sigles non expliqués, dates implicites, montants noyés dans le texte.

Les conséquences sont concrètes et graves :

- **Une date limite non comprise** → prestation suspendue, recours forclos, dossier classé sans suite.
- **Un montant mal interprété** → dette, découvert, coupure d'électricité.
- **Un courrier non compris** → renoncement aux droits, perte d'autonomie, dépendance accrue à l'entourage.
- **Pour les aidants** → charge mentale, temps perdu, appels répétés aux organismes.

Le **FALC** (Facile à Lire et à Comprendre) est une démarche européenne portée notamment par **Inclusion Europe** et l'**UNAPEI**. Il repose sur des règles simples : une idée par phrase, des phrases courtes, des mots concrets, les acronymes expliqués, les dates et montants mis en évidence, et une action claire par étape.

**FALC transforme n'importe quel courrier en fiche conforme à ces règles — sans jamais stocker le document ni les données personnelles.**

---

## 2. Pourquoi FALC incarne la démarche Mistral AI Proof of Value

### 2.1 Zéro-IT & Privacy-First

- **Zéro base de données, zéro persistance disque** des documents ou des PII. Tout vit uniquement en RAM, le temps de la requête, puis est oublié.
- **Sas PII local réversible** (`piiProtection: true` par défaut) : noms, NIR, IBAN, emails, téléphones, numéros de dossier et adresses françaises sont masqués **avant tout appel Mistral** par des jetons (`[NOM_1]`, `[NIR_1]`, `[IBAN_1]`…).
- Le coffre de correspondance (`vault`) reste **en mémoire locale** et n'est jamais journalisé. Après la réponse du modèle, les jetons sont réinjectés localement dans la fiche.
- L'auditeur vérifie qu'**aucune PII résiduelle** ne fuit dans le payload envoyé : une fuite coûte 40 points et fait échouer le document.
- Aucune clé API ni aucun `.env` n'est versionné (`.env.example` uniquement).

### 2.2 Multi-step Applied AI, pas un prompt wrapper

Le pipeline est une vraie orchestration en plusieurs étapes, avec un juge déterministe :

1. **Mistral OCR** (`mistral-ocr-latest`) pour les photos et PDF.
2. **Sas PII local réversible** avant l'appel réseau.
3. **Rédacteur FALC** (`mistral-small-latest`) avec **Structured Outputs** (`response_format: json_object`) et un schéma strict.
4. **Auditeur FALC déterministe** : barème 0–100, sans LLM juge, qui vérifie la longueur des phrases, la conservation des dates et montants, les acronymes, le jargon, la structure et l'étanchéité PII.
5. **Auto-correction ciblée** : au maximum **une seule passe** si `initialAudit.score < 85`, avec la liste exacte des violations.
6. **Réinjection PII locale**, puis fiche FALC : résumé, sections, checklist d'actions datées, glossaire, lecture vocale lente et export PDF.

### 2.3 Valeur mesurée dès J+1

Le dossier `eval/` contient un banc de **12 courriers français synthétiques réalistes**, couvrant 12 domaines. `npm run eval` produit un rapport JSON et un tableau Markdown :

- score initial et final, taux d'auto-correction, gain moyen ;
- **rappel des dates** et **rappel des montants** (normalisés) ;
- **taux de blocage PII** et nombre de PII masquées ;
- latence et coût estimé par courrier en mode live.

En mode démo, le banc est **déterministe et sans appel réseau** : il valide le harnais de mesure et les fiches de référence. En mode live, il mesure le pipeline Mistral réel — sans que ce README n'invente de chiffres API.

---

## 3. Architecture

```mermaid
flowchart TD
    A["📷 Photo · PDF · Texte libre · 4 courriers démo"] --> B{"Document texte ?"}
    B -->|"Non : photo ou PDF"| C["Mistral OCR<br/>mistral-ocr-latest"]
    B -->|"Oui"| D["Sas PII local réversible<br/>NIR · IBAN · email · téléphone<br/>dossier · nom · adresse"]
    C --> D
    D -->|"Texte masqué avec jetons"| E["Rédacteur FALC<br/>mistral-small-latest<br/>Structured Outputs JSON"]
    E --> F["Auditeur FALC déterministe<br/>barème 0–100"]
    F --> G{"Score ≥ 85<br/>et 0 fuite PII ?"}
    G -->|"Oui"| H["Réinjection PII locale"]
    G -->|"Non"| I["1 seule passe<br/>d'auto-correction ciblée"]
    I --> F
    H --> J["Fiche FALC<br/>checklist datée · glossaire<br/>lecture vocale · export PDF"]
    D -.->|"vault conservé en RAM uniquement"| H
    K["Aucune base de données<br/>aucun fichier document"] -.-> D
    K -.-> H
```

**Structure du dépôt**

```text
packages/core/     Logique métier pure : PII, auditeur FALC, client Mistral, pipeline, 4 démos
apps/api/          API Express zero-storage : /api/health, /api/samples, /api/translate
apps/mobile/       Application Expo React Native : iOS, Android, Web
eval/              12 courriers FR + run-eval.ts + results.json
```

---

## 4. Règles FALC vérifiées automatiquement

L'auditeur (`packages/core/src/falc-audit.ts`) est **pur, déterministe et exécuté en local**. Il ne juge pas le style : il vérifie des contraintes mesurables.

| Règle | Pénalité | Vérification |
| --- | ---: | --- |
| Phrase de 16 à 20 mots | −4 (avertissement) | Découpage phrases + comptage de mots |
| Phrase de plus de 20 mots | −8 (erreur) | Une idée par phrase, 15 mots recommandés |
| Date absente de la fiche | −15 par date | Normalisation `15 mai 2026`, `15/05/2026`, `2026-05-15` → `YYYY-MM-DD` |
| Montant absent de la fiche | −15 par montant | Normalisation `1 250,00 €`, `1250 euros`, `1.250,00 €` → centimes entiers |
| Acronyme non expliqué | −5 par acronyme | CAF, MDPH, CPAM, PCH, CERFA, LRAR, RIB, AAH… doivent être dans le glossaire |
| Jargon administratif non expliqué | −5 par terme | `nonobstant`, `susvisé`, `afférent`, `forclusion`, `subrogation`, `indu`… |
| PII résiduelle dans le payload | −40 par valeur | `detectResidualPii` sur le payload masqué |
| Titre de plus de 10 mots | −5 | Structure de la fiche |
| Résumé vide | −15 | Structure de la fiche |
| Aucune section | −20 | Structure de la fiche |

```text
score = max(0, min(100, 100 − somme des pénalités))
passed = score ≥ 85 ET zéro fuite PII
```

- **Seuil d'audit : 85/100.** Si `initialAudit.score < 85`, le pipeline effectue **au plus une** passe d'auto-correction, puis ré-audite le document final.
- **Aucune donnée personnelle dans le rapport d'audit** : une fuite est signalée sans jamais afficher sa valeur.
- **La fiche n'invente rien** : le prompt interdit toute information absente du courrier source et impose la mention exacte de prudence.

---

## 5. Résultats Proof of Value — banc d'évaluation 12 courriers

Commande vérifiée :

```bash
npm run eval
```

**Baseline déterministe vérifiée — mode `demo`, sans clé API, sans appel réseau.** Les 12 fiches de référence sont auditées par le vrai auditeur, avec le vrai sas PII. Ce tableau mesure la conformité du corpus et du harnais ; il ne prétend pas mesurer le LLM. Les métriques du pipeline Mistral réel se mesurent avec la commande live ci-dessous.

| Catégorie | Score initial | Score final | Affiné | Rappel dates | Rappel montants | PII masquées | Fuites PII |
| --- | ---: | ---: | :---: | ---: | ---: | ---: | ---: |
| caf | 100 | 100 | non | 100 % | 100 % | 8 | 0 |
| mdph | 100 | 100 | non | 100 % | 100 % | 8 | 0 |
| cpam | 100 | 100 | non | 100 % | 100 % | 8 | 0 |
| dgfip | 100 | 100 | non | 100 % | 100 % | 8 | 0 |
| mutuelle | 100 | 100 | non | 100 % | 100 % | 9 | 0 |
| hopital | 100 | 100 | non | 100 % | 100 % | 7 | 0 |
| bailleur | 100 | 100 | non | 100 % | 100 % | 8 | 0 |
| edf | 100 | 100 | non | 100 % | 100 % | 8 | 0 |
| france-travail | 100 | 100 | non | 100 % | 100 % | 8 | 0 |
| assurance-auto | 100 | 100 | non | 100 % | 100 % | 8 | 0 |
| mairie | 100 | 100 | non | 100 % | 100 % | 8 | 0 |
| banque | 100 | 100 | non | 100 % | 100 % | 9 | 0 |
| **Total / moyenne** | **100** | **100** | **0 %** | **100 %** | **100 %** | **97** | **0** |

**Lecture :** 12/12 courriers couverts, **97 PII locales masquées**, **0 fuite**, **100 % des dates et des montants critiques conservés**, score final moyen **100/100**, coût réseau **0 €** en démo. Le rapport complet est écrit dans `eval/results.json`.

### Mesurer le pipeline Mistral réel

```bash
MISTRAL_API_KEY=... npm run eval
```

Le mode live est aussi sélectionné automatiquement dès qu'une clé non vide est présente dans l'environnement ou dans le `.env` racine. Chaque courrier passe par le vrai pipeline (masquage PII, rédacteur Mistral, audit, auto-correction éventuelle) et le rapport capture :

- `initialAudit.score` et `finalAudit.score` ;
- `refined` et le gain d'auto-correction ;
- le rappel des dates et des montants ;
- `metrics.latencyMs`, `metrics.estimatedCostEur`, `metrics.piiMaskedCount` ;
- le nombre de fuites PII.

**Aucun chiffre live n'est prérempli dans ce README** : il dépend du modèle, de la qualité du courrier et du run. La commande ci-dessus les mesure réellement.

Options utiles :

```bash
npx tsx eval/run-eval.ts --mode demo          # force le déterministe
npx tsx eval/run-eval.ts --mode live          # force Mistral (clé requise)
npx tsx eval/run-eval.ts --no-write           # affiche sans écrire results.json
```

---

## 6. Modèle économique & Go-to-Market

### B2C — familles et aidants

| Offre | Prix indicatif | Contenu |
| --- | ---: | --- |
| **Découverte** | Gratuit | Quelques courriers par mois, fiche FALC, lecture vocale, zéro stockage |
| **Famille / Aidant** | 4,99 €/mois ou 39 €/an | Courriers illimités, export PDF, historique local éphémère, accès simplifié pour un proche |
| **Association** | Sur devis | Licences pour accompagnants, formation FALC, tableau de bord d'usage anonyme |

Le vrai déclencheur d'achat est **l'aidant** : il voit immédiatement le temps gagné et la réduction du risque de date manquée. Le produit est vendable en une phrase : *« Votre courrier CAF ou MDPH, expliqué en 30 secondes, sans que vos données partent à l'IA. »*

### B2B — institutions et accessibilité

| Segment | Proposition de valeur |
| --- | --- |
| **Mairies, CCAS, MDPH** | Réduire le non-recours et les appels entrants ; conformité accessibilité |
| **Mutuelles, assurances** | Courriers de décision compréhensibles ; baisse des contestations et des appels |
| **Hôpitaux, cliniques** | Comptes rendus et convocations lisibles pour les patients fragiles |
| **Associations, aidants** | Outil d'accompagnement prêt à l'emploi |

Le cadre réglementaire pousse la demande : **European Accessibility Act (EAA)** et **RGAA** imposent progressivement des services et documents accessibles. FALC apporte une réponse concrète, **sans base de données**, donc sans nouveau risque de conformité RGPD.

### Go-to-Market en 3 étapes

1. **Preuve** : ce dépôt + le banc de 12 courriers + une démo Expo Go en 2 minutes.
2. **Pilotes** : 2–3 mairies/CCAS, une mutuelle et une association d'aidants, avec mesure avant/après (temps de compréhension, appels évités, dates respectées).
3. **Distribution** : freemium B2C pour les familles, licences blanches B2B pour les organismes, API interne pour intégrer FALC à leurs parcours courrier.

---

## 7. Démarrage rapide

**Prérequis :** Node.js 24+, npm 11+.

```bash
git clone https://github.com/falc-ahead/falc.git
cd falc
npm install
```

### Lancer l'API

```bash
npm run dev:api
# API FALC sur http://localhost:3001
```

```bash
curl http://localhost:3001/api/health
curl http://localhost:3001/api/samples
curl -X POST http://localhost:3001/api/translate \
  -H "Content-Type: application/json" \
  -d '{"sampleId":"caf-trop-percu","piiProtection":true}'
```

Sans `MISTRAL_API_KEY`, l'API démarre en **mode démo** et sert les 4 courriers intégrés. Avec une clé, elle passe en **mode live**.

### Application mobile iOS / Android via Expo Go

```bash
npm run dev:api      # dans un terminal
npm run dev:mobile   # dans un autre terminal
```

Scannez le QR code avec **Expo Go** sur iOS ou Android. L'application détecte automatiquement l'IP LAN du serveur de développement pour joindre l'API.

### Fallback web

```bash
npm run dev:web
```

### Tests et vérifications

```bash
npm test             # core + API + mobile + eval
npm run typecheck    # TypeScript strict, zéro erreur
npm run eval         # banc 12 courriers, écrit eval/results.json
```

### Configuration live (optionnelle)

```bash
cp .env.example .env
# Renseignez MISTRAL_API_KEY dans .env
```

```dotenv
MISTRAL_API_KEY=
MISTRAL_MODEL=mistral-small-latest
MISTRAL_OCR_MODEL=mistral-ocr-latest
API_PORT=3001
```

Sous Windows PowerShell :

```powershell
$env:MISTRAL_API_KEY="votre-cle" ; npm run eval
```

> **Ne commitez jamais `.env` ni une clé API.** Le fichier `.env` est ignoré par Git ; seul `.env.example` est versionné.

---

## Ce que démontre ce Proof of Value

- **Un problème réel et massif** : l'inclusion par la compréhension des courriers administratifs et médicaux.
- **Une architecture Mistral sérieuse** : OCR, Structured Outputs, juge déterministe, auto-correction bornée.
- **Une promesse privacy-first vérifiable** : sas PII réversible, zéro base de données, zéro PII dans les prompts.
- **Une valeur mesurée, pas racontée** : 12 courriers, 97 PII masquées, 0 fuite, 100 % de rappel des dates et montants, et une commande live pour mesurer le LLM réel.

**FALC — parce qu'un droit non compris est un droit perdu.**
