import type {
  AuditReport,
  FalcDocument,
  MistralClientLike,
  PiiEntityType,
  PiiMaskResult,
  SampleLetter,
  TranslateInput,
  TranslateResult,
} from "./types.js";
import { auditFalcDocument } from "./falc-audit.js";
import { estimateCostEur } from "./mistral.js";
import { maskPii, unmaskFalcDocument } from "./pii.js";
import { getSampleById } from "./samples.js";
import {
  DEFAULT_FALC_DISCLAIMER,
  parseJsonFromLlm,
  validateFalcDocument,
} from "./validate.js";

/**
 * FALC translation pipeline.
 *
 * Zero storage: the document, the PII vault and the metrics only live in RAM
 * for the duration of the call and are never logged or persisted.
 */

const AUDIT_THRESHOLD = 85;

export const FALC_SYSTEM_PROMPT = `Tu es un rédacteur expert en FALC (Facile à lire et à comprendre), selon les règles Inclusion Europe et UNAPEI.

RÈGLES ABSOLUES :
1. Une idée par phrase et par ligne. Maximum 15 mots par phrase. Jamais plus de 20 mots.
2. Utilise la voix active et des mots simples et concrets. Supprime le jargon administratif.
3. Conserve 100 % des dates et des montants du courrier source, à l'identique ou au format standard français.
4. Les jetons de protection des données personnelles ([NOM_1], [IBAN_1], [NIR_1], [EMAIL_1], [TEL_1], [ADRESSE_1], [DOSSIER_1]) sont intouchables. Recopie-les exactement, sans les modifier, les traduire, les expliquer ni les supprimer.
5. Explique chaque acronyme et chaque terme technique dans le glossaire.
6. N'invente jamais une information absente du courrier source.
7. Utilise exactement cette mention de prudence : "${DEFAULT_FALC_DISCLAIMER}".

FORMAT DE SORTIE :
Réponds uniquement avec un objet JSON valide, sans texte autour, au format :
{
  "title": "string",
  "sender": "string",
  "urgency": "haute" | "moyenne" | "basse",
  "summary": ["string"],
  "sections": [{ "icon": "string", "heading": "string", "lines": ["string"] }],
  "actions": [{ "id": "string", "label": "string", "deadline": "string|null", "contact": "string|null", "requiredDocs": ["string"] }],
  "glossary": [{ "term": "string", "simpleExplanation": "string" }],
  "disclaimer": "string"
}

RAPPELS :
- summary : 2 à 4 phrases qui résument l'essentiel.
- sections : 2 à 4 sections avec des titres courts.
- actions : les démarches concrètes, avec l'échéance et le contact s'ils sont présents.
- glossary : une entrée par acronyme ou terme difficile.
- Toutes les phrases de summary et de sections.lines doivent faire 15 mots maximum.`;

function formatViolations(audit: AuditReport): string {
  if (audit.violations.length === 0) {
    return "Aucune violation détectée.";
  }

  return audit.violations
    .map((violation, index) => {
      const excerpt =
        violation.excerpt === undefined
          ? ""
          : `\n   Extrait fautif : « ${violation.excerpt} »`;
      return `${index + 1}. [${violation.rule}] ${violation.severity} (-${violation.penalty} points) : ${violation.message}${excerpt}`;
    })
    .join("\n");
}

/**
 * Builds the single self-correction prompt. `sourceText` is expected to be the
 * already-masked source text.
 */
export function buildRefinePrompt(
  sourceText: string,
  previousDoc: FalcDocument,
  audit: AuditReport,
): string {
  return `Ta première version FALC a obtenu ${audit.score}/100. Elle doit atteindre au moins ${AUDIT_THRESHOLD}/100.

VIOLATIONS À CORRIGER (toutes, sans exception) :
${formatViolations(audit)}

DOCUMENT FALC PRÉCÉDENT (JSON) :
${JSON.stringify(previousDoc, null, 2)}

COURRIER SOURCE (déjà masqué) :
<<<
${sourceText}
>>>

CONSIGNES DE CORRECTION :
- Corrige chaque violation listée ci-dessus.
- Coupe toute phrase de plus de 15 mots en plusieurs phrases courtes.
- Remets toutes les dates et tous les montants du courrier source.
- Explique chaque acronyme et terme technique dans le glossaire.
- Garde les jetons [TOKEN_N] exactement tels quels. Par exemple [NOM_1] ne doit jamais devenir un nom.
- Conserve exactement la mention : "${DEFAULT_FALC_DISCLAIMER}".
- Réponds uniquement avec le JSON complet du document FALC corrigé, au même schéma.`;
}

function buildUserPrompt(maskedText: string): string {
  return `Transforme ce courrier administratif français en document FALC.

COURRIER SOURCE (déjà masqué) :
<<<
${maskedText}
>>>

RAPPELS :
- Maximum 15 mots par phrase, une idée par phrase.
- Conserve toutes les dates et tous les montants.
- Recopie les jetons [TOKEN_N] exactement, sans les modifier.
- Explique chaque acronyme dans le glossaire.
- Utilise exactement la mention : "${DEFAULT_FALC_DISCLAIMER}".
- Réponds uniquement avec un objet JSON valide au format demandé.`;
}

function identityMask(text: string): PiiMaskResult {
  return {
    maskedText: text,
    vault: {},
    matches: [],
    countsByType: {},
  };
}

function maskedTypes(mask: PiiMaskResult): PiiEntityType[] {
  return Object.keys(mask.countsByType) as PiiEntityType[];
}

function elapsedMs(startedAt: number): number {
  return Math.max(0, Date.now() - startedAt);
}

function translateDemoSample(
  sample: SampleLetter,
  piiEnabled: boolean,
  model: string,
  startedAt: number,
): TranslateResult {
  const sourceMask = piiEnabled
    ? maskPii(sample.sourceText)
    : identityMask(sample.sourceText);

  const documentJson = JSON.stringify(sample.demoDocument);
  const documentMask = piiEnabled
    ? maskPii(documentJson)
    : identityMask(documentJson);

  let parsedDocument: unknown;
  try {
    parsedDocument = JSON.parse(documentMask.maskedText);
  } catch {
    throw new Error("Le document de démonstration n'est pas un JSON valide.");
  }

  const maskedDocument = validateFalcDocument(parsedDocument);
  const initialAudit = auditFalcDocument(
    sourceMask.maskedText,
    maskedDocument,
    {
      maskedPayload: `${sourceMask.maskedText}\n${documentMask.maskedText}`,
      piiVault: sourceMask.vault,
    },
  );

  const document = piiEnabled
    ? unmaskFalcDocument(maskedDocument, documentMask.vault)
    : maskedDocument;

  return {
    document,
    sourceText: sample.sourceText,
    initialAudit,
    finalAudit: initialAudit,
    refined: false,
    metrics: {
      latencyMs: elapsedMs(startedAt),
      ocrMs: 0,
      writerMs: 0,
      refineMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostEur: 0,
      piiMaskedCount: sourceMask.matches.length,
      piiMaskedTypes: maskedTypes(sourceMask),
      mode: "demo",
      model,
    },
  };
}

interface LiveOptions {
  client: MistralClientLike;
  model?: string;
}

async function translateLive(
  input: TranslateInput,
  sourceSample: SampleLetter | undefined,
  options: LiveOptions,
  piiEnabled: boolean,
  startedAt: number,
): Promise<TranslateResult> {
  const client = options.client;
  const rawText = typeof input.text === "string" ? input.text : "";
  const hasText = rawText.trim().length > 0;
  const rawBase64 =
    typeof input.fileBase64 === "string" ? input.fileBase64.trim() : "";
  const rawMimeType =
    typeof input.mimeType === "string" ? input.mimeType.trim() : "";
  const hasFile = rawBase64.length > 0 && rawMimeType.length > 0;

  let sourceText: string;
  let ocrMs = 0;

  if (hasText) {
    sourceText = rawText;
  } else if (sourceSample !== undefined) {
    sourceText = sourceSample.sourceText;
  } else if (hasFile) {
    const ocrStartedAt = Date.now();
    const ocr = await client.extractOcr(rawBase64, rawMimeType);
    ocrMs = elapsedMs(ocrStartedAt);
    sourceText = ocr.text;
  } else {
    throw new Error(
      "Aucun document à traduire : fournissez un texte, un fichier PDF ou image, ou choisissez l'un des 4 exemples intégrés.",
    );
  }

  const mask = piiEnabled ? maskPii(sourceText) : identityMask(sourceText);
  const userPrompt = buildUserPrompt(mask.maskedText);

  const writerStartedAt = Date.now();
  const firstResponse = await client.chatJson(FALC_SYSTEM_PROMPT, userPrompt);
  const writerMs = elapsedMs(writerStartedAt);

  let promptTokens = firstResponse.promptTokens;
  let completionTokens = firstResponse.completionTokens;
  let model = options.model ?? firstResponse.model;

  const draftDocument = validateFalcDocument(
    parseJsonFromLlm(firstResponse.content),
  );
  const initialAudit = auditFalcDocument(mask.maskedText, draftDocument, {
    maskedPayload: userPrompt,
    piiVault: mask.vault,
  });

  let finalDocument = draftDocument;
  let finalAudit = initialAudit;
  let refined = false;
  let refineMs = 0;

  // Exactly one self-correction pass, never more.
  if (initialAudit.score < AUDIT_THRESHOLD) {
    const refinePrompt = buildRefinePrompt(
      mask.maskedText,
      draftDocument,
      initialAudit,
    );

    const refineStartedAt = Date.now();
    const refineResponse = await client.chatJson(FALC_SYSTEM_PROMPT, refinePrompt);
    refineMs = elapsedMs(refineStartedAt);

    promptTokens += refineResponse.promptTokens;
    completionTokens += refineResponse.completionTokens;
    model = options.model ?? refineResponse.model;

    const refinedDocument = validateFalcDocument(
      parseJsonFromLlm(refineResponse.content),
    );
    const refinedAudit = auditFalcDocument(mask.maskedText, refinedDocument, {
      maskedPayload: refinePrompt,
      piiVault: mask.vault,
    });

    finalDocument = refinedDocument;
    finalAudit = refinedAudit;
    refined = true;
  }

  return {
    document: unmaskFalcDocument(finalDocument, mask.vault),
    sourceText,
    initialAudit,
    finalAudit,
    refined,
    metrics: {
      latencyMs: elapsedMs(startedAt),
      ocrMs,
      writerMs,
      refineMs,
      promptTokens,
      completionTokens,
      estimatedCostEur: estimateCostEur(promptTokens, completionTokens, model),
      piiMaskedCount: mask.matches.length,
      piiMaskedTypes: maskedTypes(mask),
      mode: "live",
      model,
    },
  };
}

export async function translateToFalc(
  input: TranslateInput,
  options?: { client?: MistralClientLike; mode?: "live" | "demo"; model?: string },
): Promise<TranslateResult> {
  const startedAt = Date.now();
  const piiEnabled = input.piiProtection !== false;

  const rawText = typeof input.text === "string" ? input.text : "";
  const hasText = rawText.trim().length > 0;
  const rawBase64 =
    typeof input.fileBase64 === "string" ? input.fileBase64.trim() : "";
  const rawMimeType =
    typeof input.mimeType === "string" ? input.mimeType.trim() : "";
  const hasFile = rawBase64.length > 0 && rawMimeType.length > 0;
  const sample =
    typeof input.sampleId === "string"
      ? getSampleById(input.sampleId)
      : undefined;

  if (!hasText && !hasFile && sample === undefined) {
    throw new Error(
      "Aucun document à traduire : fournissez un texte, un fichier PDF ou image, ou choisissez l'un des 4 exemples intégrés.",
    );
  }

  const useDemo =
    options?.mode === "demo" ||
    (options?.client === undefined && sample !== undefined);

  if (useDemo) {
    if (sample === undefined) {
      throw new Error(
        "Le mode démo utilise les 4 courriers français intégrés. Choisissez un `sampleId` parmi : caf-trop-percu, mdph-pieces, mutuelle-dentaire, hopital-suivi.",
      );
    }

    return translateDemoSample(
      sample,
      piiEnabled,
      options?.model ?? "demo-falc-fr",
      startedAt,
    );
  }

  if (options?.client === undefined) {
    throw new Error(
      "MISTRAL_API_KEY est requis pour traduire un document personnalisé. Choisissez l'un des 4 exemples intégrés pour utiliser le mode démo, ou configurez MISTRAL_API_KEY pour le mode live.",
    );
  }

  return translateLive(
    input,
    sample,
    { client: options.client, model: options.model },
    piiEnabled,
    startedAt,
  );
}
