import type {
  FalcAction,
  FalcDocument,
  FalcGlossaryEntry,
  FalcSection,
  UrgencyLevel,
} from "./types.js";

export const DEFAULT_FALC_DISCLAIMER =
  "Traduction d'aide à la compréhension — conservez le courrier original.";

type RawRecord = Record<string, unknown>;

function isPlainObject(value: unknown): value is RawRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function asTrimmedString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((entry) => {
    const text = asTrimmedString(entry);
    return text === null ? [] : [text];
  });
}

/**
 * Extracts a JSON value from an LLM response. Surrounding markdown code
 * fences and prose around the outermost JSON object are tolerated.
 */
export function parseJsonFromLlm(raw: string): unknown {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new Error(
      "Réponse LLM vide : impossible d'extraire un objet JSON valide.",
    );
  }

  const text = raw
    .trim()
    .replace(/^```[a-z0-9_-]*\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  if (text.length === 0) {
    throw new Error(
      "Réponse LLM vide après nettoyage : aucun objet JSON à analyser.",
    );
  }

  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");

    if (start === -1 || end <= start) {
      throw new Error(
        "Réponse LLM invalide : impossible d'extraire un objet JSON valide.",
      );
    }

    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      throw new Error(
        "Réponse LLM invalide : le contenu extrait n'est pas un JSON valide.",
      );
    }
  }
}

/**
 * Normalizes an untrusted LLM payload into a FalcDocument. Tolerates missing
 * optional collections and malformed values while rejecting a payload that
 * cannot produce a usable document.
 */
export function validateFalcDocument(raw: unknown): FalcDocument {
  if (!isPlainObject(raw)) {
    throw new Error(
      "Le document FALC doit être un objet JSON non nul (objet attendu).",
    );
  }

  const title = asTrimmedString(raw.title);
  if (title === null) {
    throw new Error(
      "Le document FALC doit contenir un titre (`title`) non vide.",
    );
  }

  const rawSections = Array.isArray(raw.sections) ? raw.sections : [];
  const sections: FalcSection[] = [];

  for (const entry of rawSections) {
    if (!isPlainObject(entry)) {
      continue;
    }

    const heading = asTrimmedString(entry.heading);
    if (heading === null) {
      continue;
    }

    sections.push({
      icon: asTrimmedString(entry.icon) ?? "📄",
      heading,
      lines: asStringArray(entry.lines),
    });
  }

  if (sections.length === 0) {
    throw new Error(
      "Le document FALC doit contenir une section (`sections`) valide avec un titre non vide.",
    );
  }

  const urgency: UrgencyLevel =
    raw.urgency === "haute" || raw.urgency === "moyenne" || raw.urgency === "basse"
      ? raw.urgency
      : "moyenne";

  let summary: string[];
  if (Array.isArray(raw.summary)) {
    summary = asStringArray(raw.summary);
  } else {
    const singleSummary = asTrimmedString(raw.summary);
    summary = singleSummary === null ? [] : [singleSummary];
  }

  const actions: FalcAction[] = [];
  const rawActions = Array.isArray(raw.actions) ? raw.actions : [];

  rawActions.forEach((entry, index) => {
    if (!isPlainObject(entry)) {
      return;
    }

    const label = asTrimmedString(entry.label);
    if (label === null) {
      return;
    }

    actions.push({
      id: asTrimmedString(entry.id) ?? `action-${index + 1}`,
      label,
      deadline: asTrimmedString(entry.deadline),
      contact: asTrimmedString(entry.contact),
      requiredDocs: asStringArray(entry.requiredDocs),
    });
  });

  const glossary: FalcGlossaryEntry[] = [];
  const rawGlossary = Array.isArray(raw.glossary) ? raw.glossary : [];

  for (const entry of rawGlossary) {
    if (!isPlainObject(entry)) {
      continue;
    }

    const term = asTrimmedString(entry.term);
    const simpleExplanation = asTrimmedString(entry.simpleExplanation);

    if (term === null || simpleExplanation === null) {
      continue;
    }

    glossary.push({ term, simpleExplanation });
  }

  return {
    title,
    sender: asTrimmedString(raw.sender) ?? "Organisme",
    urgency,
    summary,
    sections,
    actions,
    glossary,
    disclaimer: asTrimmedString(raw.disclaimer) ?? DEFAULT_FALC_DISCLAIMER,
  };
}
