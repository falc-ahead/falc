import type {
  AuditReport,
  AuditRuleId,
  AuditStats,
  AuditViolation,
  FalcDocument,
} from "./types.js";
import { detectResidualPii } from "./pii.js";

/**
 * Deterministic FALC compliance auditor.
 *
 * The audit is pure and in-memory: it never logs, persists or returns raw PII
 * coming from the vault. A PII leak is reported without its value.
 */

const KNOWN_ACRONYMS = [
  "CAF",
  "MDPH",
  "CPAM",
  "RIB",
  "IBAN",
  "PCH",
  "AAH",
  "ALD",
  "CERFA",
  "LRAR",
  "CMI",
  "RQTH",
  "RSA",
  "APL",
  "AEEH",
  "SSIAD",
  "EHPAD",
  "AMELI",
  "URSSAF",
  "DGFIP",
] as const;

const COMPLEX_JARGON = [
  "nonobstant",
  "susvisé",
  "afférent",
  "concomitant",
  "préalablement",
  "en l'absence de régularisation",
  "forclusion",
  "subrogation",
  "indu",
  "prorata",
  "caducité",
  "ayants droit",
] as const;

const FRENCH_MONTHS: Record<string, number> = {
  janvier: 1,
  fevrier: 2,
  mars: 3,
  avril: 4,
  mai: 5,
  juin: 6,
  juillet: 7,
  aout: 8,
  septembre: 9,
  octobre: 10,
  novembre: 11,
  decembre: 12,
};

const ISO_DATE_PATTERN = /(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/gu;

const NUMERIC_DATE_PATTERN =
  /(?<!\d)(\d{1,2})([/.-])(\d{1,2})\2(\d{4})(?!\d)/gu;

const FRENCH_DATE_PATTERN =
  /(?<!\d)(\d{1,2})\s*(?:er)?\s+(janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)\s+(\d{4})(?!\d)/giu;

const AMOUNT_PATTERN =
  /(?<![\d.,])((?:\d{1,3}(?:[\s\u00A0\u202F.]\d{3})+|\d+)(?:[.,]\d{1,2})?)\s*(?:€|euros?\b)/giu;

const PII_TOKEN_PATTERN = /\[[A-Z]+_\d+\]/g;

const SENTENCE_BREAK_PATTERN = /[.!?]+(?=\s|$)/u;
const LINE_BREAK_PATTERN = /\r?\n|\r/u;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function isValidDayMonth(day: number, month: number): boolean {
  return day >= 1 && day <= 31 && month >= 1 && month <= 12;
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
}

function normalizeMonthName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase();
}

/**
 * Converts a matched amount (without its currency unit) to a canonical
 * integer-cents string. French conventions are supported:
 * - `1 250,00` / `1.250,00` use spaces or dots as thousands separators;
 * - `486.50` uses a trailing dot with one or two digits as the decimal mark.
 */
function amountToCents(raw: string): string {
  const cleaned = raw.replace(/[\s\u00A0\u202F]/gu, "");

  let integerPart: string;
  let fractionPart: string;

  const commaIndex = cleaned.lastIndexOf(",");
  if (commaIndex !== -1) {
    integerPart = cleaned.slice(0, commaIndex).replace(/\./gu, "");
    fractionPart = cleaned.slice(commaIndex + 1);
  } else {
    const dotIndex = cleaned.lastIndexOf(".");
    if (dotIndex !== -1 && cleaned.length - dotIndex - 1 <= 2) {
      integerPart = cleaned.slice(0, dotIndex).replace(/\./gu, "");
      fractionPart = cleaned.slice(dotIndex + 1);
    } else {
      integerPart = cleaned.replace(/\./gu, "");
      fractionPart = "";
    }
  }

  const normalizedInteger = integerPart.replace(/^0+(?=\d)/u, "") || "0";
  const normalizedFraction = fractionPart.padEnd(2, "0").slice(0, 2) || "00";
  const cents =
    BigInt(normalizedInteger) * 100n + BigInt(normalizedFraction);

  return cents.toString();
}

/**
 * Extracts critical facts that must survive the FALC rewrite.
 *
 * Dates are normalized to `YYYY-MM-DD`, amounts to integer cents strings.
 * Both arrays are deduplicated and deterministically ordered.
 */
export function extractCriticalFacts(text: string): {
  dates: string[];
  amounts: string[];
} {
  const dates = new Set<string>();
  const amounts = new Set<string>();

  if (typeof text !== "string" || text.length === 0) {
    return { dates: [], amounts: [] };
  }

  for (const match of text.matchAll(ISO_DATE_PATTERN)) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    if (isValidDayMonth(day, month)) {
      dates.add(toIsoDate(year, month, day));
    }
  }

  for (const match of text.matchAll(NUMERIC_DATE_PATTERN)) {
    const day = Number(match[1]);
    const month = Number(match[3]);
    const year = Number(match[4]);

    if (isValidDayMonth(day, month)) {
      dates.add(toIsoDate(year, month, day));
    }
  }

  for (const match of text.matchAll(FRENCH_DATE_PATTERN)) {
    const day = Number(match[1]);
    const month = FRENCH_MONTHS[normalizeMonthName(match[2])];
    const year = Number(match[3]);

    if (month !== undefined && isValidDayMonth(day, month)) {
      dates.add(toIsoDate(year, month, day));
    }
  }

  for (const match of text.matchAll(AMOUNT_PATTERN)) {
    amounts.add(amountToCents(match[1]));
  }

  return {
    dates: [...dates].sort((a, b) => a.localeCompare(b)),
    amounts: [...amounts].sort((a, b) => {
      const left = BigInt(a);
      const right = BigInt(b);
      return left < right ? -1 : left > right ? 1 : 0;
    }),
  };
}

function splitSentences(text: string): string[] {
  return text
    .split(LINE_BREAK_PATTERN)
    .flatMap((line) => line.split(SENTENCE_BREAK_PATTERN))
    .map((sentence) => sentence.trim())
    .filter(
      (sentence) => sentence.length > 0 && /[\p{L}\p{N}]/u.test(sentence),
    );
}

function countWords(text: string): number {
  let words = 0;

  for (const token of text.split(/\s+/u)) {
    if (token.length > 0 && /[\p{L}\p{N}]/u.test(token)) {
      words += 1;
    }
  }

  return words;
}

function collectSentences(doc: FalcDocument): string[] {
  const fragments: string[] = [...doc.summary];

  for (const section of doc.sections) {
    fragments.push(...section.lines);
  }

  return fragments.flatMap(splitSentences);
}

/** Full document text used to verify date and amount preservation. */
function collectFactText(doc: FalcDocument): string {
  const parts: string[] = [doc.title, doc.sender, ...doc.summary];

  for (const section of doc.sections) {
    parts.push(section.heading, ...section.lines);
  }

  for (const action of doc.actions) {
    parts.push(action.label, ...action.requiredDocs);
    if (action.deadline !== null) {
      parts.push(action.deadline);
    }
    if (action.contact !== null) {
      parts.push(action.contact);
    }
  }

  for (const entry of doc.glossary) {
    parts.push(entry.term, entry.simpleExplanation);
  }

  return parts.join("\n");
}

/**
 * User-facing text only. The glossary is deliberately excluded because that
 * is where a complex term or acronym is explained.
 */
function collectUserFacingText(doc: FalcDocument): string {
  const parts: string[] = [doc.title, ...doc.summary];

  for (const section of doc.sections) {
    parts.push(section.heading, ...section.lines);
  }

  for (const action of doc.actions) {
    parts.push(action.label, ...action.requiredDocs);
  }

  return parts.join("\n").replace(PII_TOKEN_PATTERN, " ");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

/** Case-insensitive, Unicode-aware whole-word/phrase test. */
function containsTerm(haystack: string, term: string): boolean {
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`,
    "iu",
  );
  return pattern.test(haystack);
}

function collectExplainedAcronyms(
  glossary: FalcDocument["glossary"],
): Set<string> {
  const explained = new Set<string>();

  for (const entry of glossary) {
    const upperTerm = entry.term.toUpperCase();
    for (const acronym of KNOWN_ACRONYMS) {
      if (containsTerm(upperTerm, acronym)) {
        explained.add(acronym);
      }
    }
  }

  return explained;
}

function normalizeForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[’‘`]/gu, "'")
    .replace(/\s+/gu, " ")
    .trim();
}

function isJargonExplained(
  term: string,
  normalizedGlossaryTerms: readonly string[],
): boolean {
  const needle = normalizeForMatch(term);
  return normalizedGlossaryTerms.some(
    (entry) => entry === needle || containsTerm(entry, needle),
  );
}

function formatCents(cents: string): string {
  const padded = cents.padStart(3, "0");
  const euros = padded.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/gu, " ");
  return `${euros},${padded.slice(-2)} €`;
}

export function auditFalcDocument(
  sourceText: string,
  doc: FalcDocument,
  options?: { maskedPayload?: string; piiVault?: Record<string, string> },
): AuditReport {
  const violations: AuditViolation[] = [];
  let totalPenalty = 0;

  const addViolation = (
    rule: AuditRuleId,
    severity: AuditViolation["severity"],
    message: string,
    penalty: number,
    excerpt?: string,
  ): void => {
    const violation: AuditViolation = { rule, severity, message, penalty };
    if (excerpt !== undefined) {
      violation.excerpt = excerpt;
    }
    violations.push(violation);
    totalPenalty += penalty;
  };

  // 1. Sentence length.
  const sentences = collectSentences(doc);
  let totalWords = 0;
  let maxWordsInSentence = 0;

  for (const sentence of sentences) {
    const wordCount = countWords(sentence);
    totalWords += wordCount;
    maxWordsInSentence = Math.max(maxWordsInSentence, wordCount);

    if (wordCount > 20) {
      addViolation(
        "SENTENCE_TOO_LONG",
        "error",
        `Phrase trop longue (${wordCount} mots, maximum 20).`,
        8,
        sentence,
      );
    } else if (wordCount > 15) {
      addViolation(
        "SENTENCE_TOO_LONG",
        "warning",
        `Phrase longue (${wordCount} mots, 15 recommandés).`,
        4,
        sentence,
      );
    }
  }

  // 2 & 3. Date and amount preservation.
  const sourceFacts = extractCriticalFacts(sourceText);
  const outputFacts = extractCriticalFacts(collectFactText(doc));
  const outputDates = new Set(outputFacts.dates);
  const outputAmounts = new Set(outputFacts.amounts);

  let datesPreserved = 0;
  for (const date of sourceFacts.dates) {
    if (outputDates.has(date)) {
      datesPreserved += 1;
    } else {
      addViolation(
        "MISSING_DATE",
        "error",
        `Date absente du document FALC : ${date}.`,
        15,
      );
    }
  }

  let amountsPreserved = 0;
  for (const amount of sourceFacts.amounts) {
    if (outputAmounts.has(amount)) {
      amountsPreserved += 1;
    } else {
      addViolation(
        "MISSING_AMOUNT",
        "error",
        `Montant absent du document FALC : ${amount} centimes (${formatCents(amount)}).`,
        15,
      );
    }
  }

  // 4. Unexplained administrative/medical acronyms.
  const userFacingText = collectUserFacingText(doc);
  const explainedAcronyms = collectExplainedAcronyms(doc.glossary);
  const unexplainedAcronyms: string[] = [];

  for (const acronym of KNOWN_ACRONYMS) {
    if (explainedAcronyms.has(acronym)) {
      continue;
    }
    if (containsTerm(userFacingText, acronym)) {
      unexplainedAcronyms.push(acronym);
    }
  }

  unexplainedAcronyms.sort((left, right) => left.localeCompare(right));

  for (const acronym of unexplainedAcronyms) {
    addViolation(
      "UNEXPLAINED_ACRONYM",
      "warning",
      `Acronyme non expliqué dans le glossaire : ${acronym}.`,
      5,
    );
  }

  // 5. Complex bureaucratic jargon.
  const normalizedUserText = normalizeForMatch(userFacingText);
  const normalizedGlossaryTerms = doc.glossary
    .map((entry) => normalizeForMatch(entry.term))
    .filter((entry) => entry.length > 0);

  for (const term of COMPLEX_JARGON) {
    if (isJargonExplained(term, normalizedGlossaryTerms)) {
      continue;
    }
    if (containsTerm(normalizedUserText, normalizeForMatch(term))) {
      addViolation(
        "COMPLEX_JARGON",
        "warning",
        `Terme administratif complexe non expliqué : « ${term} ».`,
        5,
      );
    }
  }

  // 6. Residual PII in the masked payload.
  let piiLeaks = 0;
  if (options?.maskedPayload !== undefined && options.piiVault !== undefined) {
    const leaked = detectResidualPii(options.maskedPayload, options.piiVault);
    piiLeaks = leaked.length;

    for (let index = 0; index < leaked.length; index += 1) {
      // Never include the leaked value in the report so logs stay PII-free.
      addViolation(
        "PII_LEAK",
        "error",
        "Donnée personnelle résiduelle détectée dans le payload masqué.",
        40,
      );
    }
  }

  // 7. Structure checks.
  if (countWords(doc.title) > 10) {
    addViolation(
      "STRUCTURE_CHECK",
      "warning",
      "Titre trop long : plus de 10 mots.",
      5,
    );
  }

  if (doc.summary.length === 0) {
    addViolation(
      "STRUCTURE_CHECK",
      "error",
      "Le résumé (`summary`) est vide.",
      15,
    );
  }

  if (doc.sections.length === 0) {
    addViolation(
      "STRUCTURE_CHECK",
      "error",
      "Le document ne contient aucune section.",
      20,
    );
  }

  const score = Math.max(0, Math.min(100, 100 - totalPenalty));

  const stats: AuditStats = {
    totalSentences: sentences.length,
    avgWordsPerSentence:
      sentences.length === 0
        ? 0
        : Math.round((totalWords / sentences.length) * 100) / 100,
    maxWordsInSentence,
    datesFoundInSource: sourceFacts.dates.length,
    datesPreserved,
    amountsFoundInSource: sourceFacts.amounts.length,
    amountsPreserved,
    unexplainedAcronyms,
    piiLeaks,
  };

  return {
    score,
    passed: score >= 85 && piiLeaks === 0,
    violations,
    stats,
  };
}
