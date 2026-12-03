export type UrgencyLevel = "haute" | "moyenne" | "basse";

export interface FalcSection {
  icon: string;
  heading: string;
  lines: string[];
}

export interface FalcAction {
  id: string;
  label: string;
  deadline: string | null;
  contact: string | null;
  requiredDocs: string[];
}

export interface FalcGlossaryEntry {
  term: string;
  simpleExplanation: string;
}

export interface FalcDocument {
  title: string;
  sender: string;
  urgency: UrgencyLevel;
  summary: string[];
  sections: FalcSection[];
  actions: FalcAction[];
  glossary: FalcGlossaryEntry[];
  disclaimer: string;
}

export type PiiEntityType =
  | "NIR"
  | "IBAN"
  | "EMAIL"
  | "PHONE"
  | "DOSSIER"
  | "PERSON"
  | "ADDRESS";

export interface PiiMatch {
  type: PiiEntityType;
  token: string;
  original: string;
  start: number;
  end: number;
}

export interface PiiMaskResult {
  maskedText: string;
  vault: Record<string, string>;
  matches: PiiMatch[];
  countsByType: Partial<Record<PiiEntityType, number>>;
}

export type AuditRuleId =
  | "SENTENCE_TOO_LONG"
  | "MISSING_DATE"
  | "MISSING_AMOUNT"
  | "UNEXPLAINED_ACRONYM"
  | "COMPLEX_JARGON"
  | "PII_LEAK"
  | "STRUCTURE_CHECK";

export interface AuditViolation {
  rule: AuditRuleId;
  severity: "error" | "warning";
  message: string;
  penalty: number;
  excerpt?: string;
}

export interface AuditStats {
  totalSentences: number;
  avgWordsPerSentence: number;
  maxWordsInSentence: number;
  datesFoundInSource: number;
  datesPreserved: number;
  amountsFoundInSource: number;
  amountsPreserved: number;
  unexplainedAcronyms: string[];
  piiLeaks: number;
}

export interface AuditReport {
  score: number;
  passed: boolean;
  violations: AuditViolation[];
  stats: AuditStats;
}

export interface TranslateInput {
  text?: string;
  sampleId?: string;
  fileBase64?: string;
  mimeType?: string;
  piiProtection?: boolean;
}

export interface TranslateMetrics {
  latencyMs: number;
  ocrMs: number;
  writerMs: number;
  refineMs: number;
  promptTokens: number;
  completionTokens: number;
  estimatedCostEur: number;
  piiMaskedCount: number;
  piiMaskedTypes: PiiEntityType[];
  mode: "live" | "demo";
  model: string;
}

export interface TranslateResult {
  document: FalcDocument;
  sourceText: string;
  initialAudit: AuditReport;
  finalAudit: AuditReport;
  refined: boolean;
  metrics: TranslateMetrics;
}

export interface SampleLetter {
  id: string;
  label: string;
  sender: string;
  category: string;
  description: string;
  sourceText: string;
  demoDocument: FalcDocument;
}

export interface MistralChatResponse {
  content: string;
  promptTokens: number;
  completionTokens: number;
  model: string;
}

export interface MistralClientLike {
  extractOcr(
    base64: string,
    mimeType: string,
  ): Promise<{ text: string; latencyMs: number }>;
  chatJson(
    systemPrompt: string,
    userPrompt: string,
  ): Promise<MistralChatResponse>;
}
