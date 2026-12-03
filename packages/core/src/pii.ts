import type {
  FalcDocument,
  PiiEntityType,
  PiiMaskResult,
  PiiMatch,
} from "./types.js";

/**
 * Local, reversible French PII airlock.
 *
 * Everything stays in memory: the vault is returned to the caller and is never
 * logged or persisted here.
 */

interface PiiCandidate {
  type: PiiEntityType;
  original: string;
  start: number;
  end: number;
}

interface PiiDetector {
  type: PiiEntityType;
  regex: RegExp;
}

const TOKEN_PREFIX: Record<PiiEntityType, string> = {
  NIR: "NIR",
  IBAN: "IBAN",
  EMAIL: "EMAIL",
  PHONE: "TEL",
  DOSSIER: "DOSSIER",
  PERSON: "NOM",
  ADDRESS: "ADRESSE",
};

/** Lower number wins when two candidates start at the same offset. */
const PRIORITY: Record<PiiEntityType, number> = {
  NIR: 0,
  IBAN: 1,
  EMAIL: 2,
  ADDRESS: 3,
  DOSSIER: 4,
  PHONE: 5,
  PERSON: 6,
};

const NIR_PATTERN =
  /(?<![\p{L}\d])[12][ \t\u00a0]?\d{2}[ \t\u00a0]?(?:0[1-9]|1[0-2]|[2-9]\d)[ \t\u00a0]?(?:\d{2}|2[ABab])[ \t\u00a0]?\d{3}[ \t\u00a0]?\d{3}(?:[ \t\u00a0]?\d{2})?(?![\p{L}\d])/gu;

const IBAN_PATTERN =
  /(?<![\p{L}\d])FR\d{2}(?:[ \t\u00a0]?[A-Z0-9]{4}){5}[ \t\u00a0]?[A-Z0-9]{1,3}(?![\p{L}\d])/giu;

const EMAIL_PATTERN =
  /(?<![\p{L}\d._%+'-])[A-Z0-9._%+'-]+@[A-Z0-9.-]+\.[A-Z]{2,}(?![\p{L}\d])/giu;

const PHONE_PATTERN =
  /(?<![\d/])(?:\+33|0033|0)[ \t\u00a0]?[1-9](?:[ \t\u00a0.-]?\d{2}){4}(?![\d/])/gu;

/**
 * Only the identifier itself is captured. The label (e.g. "Dossier MDPH :")
 * stays in the masked text so the FALC writer knows what the token means.
 */
const DOSSIER_PATTERN =
  /(?<![\p{L}\d])(?:allocataire|dossier(?:\s+(?:MDPH|CAF|CPAM))?|adhérent|adherent|contrat|référence|reference|n[°º]\s*fiscal|numéro\s+fiscal|numero\s+fiscal|numéro\s+client|numero\s+client|identifiant)\s*(?:(?:n[°º]|numéro|numero)\s*)?(?::|#)?\s*(?<id>(?=[A-Z0-9./-]*\d)[A-Z0-9](?:[A-Z0-9./-]*[A-Z0-9])?(?:[ \t\u00a0\u202f]\d(?:[A-Z0-9./-]*[A-Z0-9])?)*)(?![\p{L}\d])/giu;

/** A dossier identifier that is really a date must never be masked. */
const DOSSIER_DATE_PATTERN =
  /^(?:\d{2}[/.-]\d{2}[/.-]\d{4}|\d{4}[/.-]\d{2}[/.-]\d{2})$/u;

/** A dossier identifier followed by a currency unit is really an amount. */
const DOSSIER_AMOUNT_SUFFIX_PATTERN =
  /^(?:[ \t\u00a0\u202f]*(?:€|euros?\b)|,\d{2}(?!\d))/iu;

const PERSON_NAME_PART_SOURCE = String.raw`\p{Lu}[\p{L}\p{M}'’-]*`;

const PERSON_PARTICLE_SOURCE = String.raw`(?:de|du|des|la|le)`;

/**
 * A surname may start with a noble particle ("de la Tour", "du Bellay").
 * A bare "la"/"le" is not accepted as a leading particle so title phrases
 * such as "M. le Maire" are not mistaken for names.
 */
const PERSON_LEADING_PARTICLE_SOURCE = String.raw`(?:(?:de|du|des)[ \t]+(?:(?:la|le)[ \t]+)?|(?:la|le)[ \t]+(?:de|du|des)[ \t]+)`;

const PERSON_PATTERN = new RegExp(
  String.raw`(?<![\p{L}])(?:M\.|Mme\.?|Madame|Monsieur|Dr\.?|Docteur)[ \t]+` +
    String.raw`(?<name>(?:${PERSON_LEADING_PARTICLE_SOURCE})*${PERSON_NAME_PART_SOURCE}` +
    String.raw`(?:(?:[ \t]+(?:${PERSON_PARTICLE_SOURCE}[ \t]+)*${PERSON_NAME_PART_SOURCE})){0,4})` +
    String.raw`(?![\p{L}])`,
  "gu",
);

const STREET_TYPE_SOURCE = [
  "[Rr][Uu][Ee]",
  "[Aa][Vv][Ee][Nn][Uu][Ee]",
  "[Bb][Oo][Uu][Ll][Ee][Vv][Aa][Rr][Dd]",
  "[Aa][Ll][Ll][ÉéEe][Ee]",
  "[Ii][Mm][Pp][Aa][Ss][Ss][Ee]",
  "[Cc][Hh][Ee][Mm][Ii][Nn]",
  "[Pp][Ll][Aa][Cc][Ee]",
  "[Rr][Oo][Uu][Tt][Ee]",
  "[Cc][Oo][Uu][Rr][Ss]",
  "[Ss][Qq][Uu][Aa][Rr][Ee]",
  "[Rr][ÉéEe][Ss][Ii][Dd][Ee][Nn][Cc][Ee]",
].join("|");

/** Street types accept every casing, including ALL-CAPS addresses. */
const ADDRESS_PATTERN = new RegExp(
  String.raw`(?<![\p{L}\d])\d{1,4}[ \t]?(?:[Bb][Ii][Ss]|[Tt][Ee][Rr]|[Qq][Uu][Aa][Tt][Ee][Rr])?[ \t]+(?:${STREET_TYPE_SOURCE})` +
    String.raw`[ \t]+[^\r\n,]{2,80}?(?:[ \t]*,[ \t]*|[ \t]*\r?\n[ \t]*|[ \t]+)\d{5}[ \t]+(?:\p{Lu}[\p{L}\p{M}'’-]*(?:[ \t]+\p{Lu}[\p{L}\p{M}'’-]*)?)(?![\p{L}\d])`,
  "gu",
);

const DETECTORS: readonly PiiDetector[] = [
  { type: "NIR", regex: NIR_PATTERN },
  { type: "IBAN", regex: IBAN_PATTERN },
  { type: "EMAIL", regex: EMAIL_PATTERN },
  { type: "PHONE", regex: PHONE_PATTERN },
  { type: "DOSSIER", regex: DOSSIER_PATTERN },
  { type: "PERSON", regex: PERSON_PATTERN },
  { type: "ADDRESS", regex: ADDRESS_PATTERN },
];

const TOKEN_PATTERN_SOURCE = /\[[A-Z]+_\d+\]/g;

const TOKEN_TYPE_PATTERN = /^\[([A-Z]+)_\d+\]$/;

const WHITESPACE_NORMALIZED_TYPES = new Set<string>([
  "IBAN",
  "NIR",
  "TEL",
  "PHONE",
  "DOSSIER",
]);

function collectCandidates(text: string): PiiCandidate[] {
  const candidates: PiiCandidate[] = [];

  for (const detector of DETECTORS) {
    for (const match of text.matchAll(detector.regex)) {
      let original = match[0];

      if (detector.type === "DOSSIER") {
        original = match.groups?.["id"] ?? "";
      } else if (detector.type === "PERSON") {
        original = match.groups?.["name"] ?? "";
      }

      if (original.length === 0) {
        continue;
      }

      if (
        detector.type === "DOSSIER" &&
        original.replace(/[ \t\u00a0\u202f]/g, "").length < 3
      ) {
        continue;
      }

      // The dossier regex captures the identifier as its trailing group, so
      // the match end is also the identifier end.
      const start =
        (match.index ?? 0) + (match[0].length - original.length);
      const end = start + original.length;

      if (
        detector.type === "DOSSIER" &&
        (DOSSIER_DATE_PATTERN.test(original) ||
          DOSSIER_AMOUNT_SUFFIX_PATTERN.test(text.slice(end)))
      ) {
        continue;
      }

      candidates.push({
        type: detector.type,
        original,
        start,
        end,
      });
    }
  }

  return candidates;
}

function resolveOverlaps(candidates: PiiCandidate[]): PiiCandidate[] {
  candidates.sort((a, b) => {
    if (a.start !== b.start) {
      return a.start - b.start;
    }

    const byLength = b.end - b.start - (a.end - a.start);
    if (byLength !== 0) {
      return byLength;
    }

    return PRIORITY[a.type] - PRIORITY[b.type];
  });

  const accepted: PiiCandidate[] = [];
  for (const candidate of candidates) {
    const lastAccepted = accepted[accepted.length - 1];

    if (lastAccepted !== undefined && candidate.start < lastAccepted.end) {
      continue;
    }

    accepted.push(candidate);
  }

  return accepted;
}

/**
 * Masks French PII with reversible tokens such as `[NIR_1]` or `[NOM_2]`.
 * Overlapping detections are resolved deterministically: earliest start first,
 * then longest span, then fixed type priority.
 *
 * `countsByType` counts distinct vaulted values per entity type. `matches`
 * contains one entry per occurrence, and repeated values share one token.
 */
export function maskPii(text: string): PiiMaskResult {
  const accepted = resolveOverlaps(collectCandidates(text));

  const counters = new Map<PiiEntityType, number>();
  const tokenByValue = new Map<string, string>();
  const vault: Record<string, string> = {};
  const matches: PiiMatch[] = [];

  let maskedText = "";
  let cursor = 0;

  for (const candidate of accepted) {
    const valueKey = `${candidate.type}\u0000${candidate.original}`;
    let token = tokenByValue.get(valueKey);

    if (token === undefined) {
      const next = (counters.get(candidate.type) ?? 0) + 1;
      counters.set(candidate.type, next);
      token = `[${TOKEN_PREFIX[candidate.type]}_${next}]`;
      tokenByValue.set(valueKey, token);
      vault[token] = candidate.original;
    }

    maskedText += text.slice(cursor, candidate.start) + token;
    cursor = candidate.end;

    matches.push({
      type: candidate.type,
      token,
      original: candidate.original,
      start: candidate.start,
      end: candidate.end,
    });
  }

  maskedText += text.slice(cursor);

  const countsByType: Partial<Record<PiiEntityType, number>> = {};
  for (const [type, count] of counters) {
    countsByType[type] = count;
  }

  return { maskedText, vault, matches, countsByType };
}

/**
 * Restores known tokens in a single pass. A single pass is required so that
 * `[NOM_1]` can never corrupt `[NOM_10]`.
 */
export function unmaskPii(
  text: string,
  vault: Record<string, string>,
): string {
  const tokenPattern = new RegExp(TOKEN_PATTERN_SOURCE.source, "g");

  return text.replace(tokenPattern, (token) =>
    Object.prototype.hasOwnProperty.call(vault, token) ? vault[token] : token,
  );
}

function unmaskNullable(
  value: string | null,
  vault: Record<string, string>,
): string | null {
  return value === null ? null : unmaskPii(value, vault);
}

/** Returns a new FalcDocument with every text field unmasked. */
export function unmaskFalcDocument(
  doc: FalcDocument,
  vault: Record<string, string>,
): FalcDocument {
  return {
    ...doc,
    title: unmaskPii(doc.title, vault),
    sender: unmaskPii(doc.sender, vault),
    summary: doc.summary.map((line) => unmaskPii(line, vault)),
    sections: doc.sections.map((section) => ({
      ...section,
      heading: unmaskPii(section.heading, vault),
      lines: section.lines.map((line) => unmaskPii(line, vault)),
    })),
    actions: doc.actions.map((action) => ({
      ...action,
      label: unmaskPii(action.label, vault),
      deadline: unmaskNullable(action.deadline, vault),
      contact: unmaskNullable(action.contact, vault),
      requiredDocs: action.requiredDocs.map((item) => unmaskPii(item, vault)),
    })),
    glossary: doc.glossary.map((entry) => ({
      ...entry,
      term: unmaskPii(entry.term, vault),
      simpleExplanation: unmaskPii(entry.simpleExplanation, vault),
    })),
    disclaimer: unmaskPii(doc.disclaimer, vault),
  };
}

/**
 * Returns vault originals that still appear verbatim (or, for identifiers
 * split by whitespace, after whitespace normalization) in `text`.
 */
export function detectResidualPii(
  text: string,
  vault: Record<string, string>,
): string[] {
  const leaks: string[] = [];
  const seen = new Set<string>();
  const normalizedText = text.replace(/\s+/g, "");

  for (const [token, original] of Object.entries(vault)) {
    if (typeof original !== "string" || original.length === 0) {
      continue;
    }

    if (seen.has(original)) {
      continue;
    }

    if (text.includes(original)) {
      seen.add(original);
      leaks.push(original);
      continue;
    }

    const type = TOKEN_TYPE_PATTERN.exec(token)?.[1];
    if (type === undefined || !WHITESPACE_NORMALIZED_TYPES.has(type)) {
      continue;
    }

    const normalizedOriginal = original.replace(/\s+/g, "");
    if (
      normalizedOriginal.length >= 4 &&
      normalizedText.includes(normalizedOriginal)
    ) {
      seen.add(original);
      leaks.push(original);
    }
  }

  return leaks;
}
