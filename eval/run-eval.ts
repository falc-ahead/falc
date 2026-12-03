import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  auditFalcDocument,
  createMistralClient,
  detectResidualPii,
  extractCriticalFacts,
  maskPii,
  translateToFalc,
} from "@falc/core";
import type { FalcDocument, MistralClientLike } from "@falc/core";

/**
 * FALC Proof of Value benchmark.
 *
 * Zero storage: the letters, the PII vaults and the generated documents only
 * live in RAM. The only file written is the aggregate benchmark report, which
 * contains scores and counts, never document text or PII.
 */

export type EvalMode = "demo" | "live";

export interface EvalDatasetItem {
  id: string;
  category: string;
  sender: string;
  sourceText: string;
  expectedDates: string[];
  expectedAmounts: string[];
  expectedPiiCount: number;
  demoDocument: FalcDocument;
}

export interface EvaluationItemResult {
  id: string;
  category: string;
  sender: string;
  initialScore: number;
  finalScore: number;
  refined: boolean;
  expectedDates: string[];
  expectedAmounts: string[];
  missingDates: string[];
  missingAmounts: string[];
  dateRecallPct: number;
  amountRecallPct: number;
  piiMaskedCount: number;
  piiLeakCount: number;
  latencyMs: number;
  estimatedCostEur: number;
}

export interface EvaluationReport {
  mode: EvalMode;
  model: string;
  count: number;
  avgInitialScore: number;
  avgFinalScore: number;
  refinementRatePct: number;
  avgRefinementGain: number;
  dateRecallPct: number;
  amountRecallPct: number;
  piiBlockRate: number;
  totalPiiMasked: number;
  avgLatencyMs: number;
  avgCostEur: number;
  items: EvaluationItemResult[];
}

export interface RunEvaluationOptions {
  mode?: EvalMode;
  client?: MistralClientLike;
  datasetPath?: string;
  /** Empty string disables the JSON report (used by tests). */
  outputPath?: string;
}

const EVAL_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(EVAL_DIR, "..");
const DEFAULT_DATASET_PATH = path.join(EVAL_DIR, "dataset.json");
const DEFAULT_OUTPUT_PATH = path.join(EVAL_DIR, "results.json");
const DEFAULT_LIVE_MODEL = "mistral-small-latest";
const DEMO_MODEL = "demo-falc-fr";

function round(value: number, digits = 2): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function average(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function trimmedEnv(name: string): string {
  return (process.env[name] ?? "").trim();
}

/** Loads the root `.env` when present, without ever logging its contents. */
function loadRootEnv(): void {
  const envPath = path.join(ROOT_DIR, ".env");

  if (!existsSync(envPath)) {
    return;
  }

  try {
    process.loadEnvFile(envPath);
  } catch {
    // A malformed local .env must not break the deterministic demo mode.
  }
}

function resolveMode(options: RunEvaluationOptions): EvalMode {
  if (options.mode !== undefined) {
    return options.mode;
  }

  return options.client !== undefined || trimmedEnv("MISTRAL_API_KEY").length > 0
    ? "live"
    : "demo";
}

function resolveDatasetPath(datasetPath: string | undefined): string {
  if (datasetPath === undefined) {
    return DEFAULT_DATASET_PATH;
  }

  return path.isAbsolute(datasetPath)
    ? datasetPath
    : path.resolve(ROOT_DIR, datasetPath);
}

function resolveOutputPath(outputPath: string | undefined): string | null {
  if (outputPath === undefined) {
    return DEFAULT_OUTPUT_PATH;
  }

  if (outputPath.trim().length === 0) {
    return null;
  }

  return path.isAbsolute(outputPath)
    ? outputPath
    : path.resolve(ROOT_DIR, outputPath);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function loadDataset(datasetPath: string): EvalDatasetItem[] {
  let parsed: unknown;

  try {
    parsed = JSON.parse(readFileSync(datasetPath, "utf8"));
  } catch {
    throw new Error(
      `Impossible de lire le jeu de données d'évaluation : ${datasetPath}`,
    );
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error(
      "Le jeu de données d'évaluation doit être un tableau non vide.",
    );
  }

  const items: EvalDatasetItem[] = [];

  for (const entry of parsed) {
    if (
      !isRecord(entry) ||
      typeof entry.id !== "string" ||
      typeof entry.category !== "string" ||
      typeof entry.sourceText !== "string" ||
      !isRecord(entry.demoDocument) ||
      !Array.isArray(entry.expectedDates) ||
      !Array.isArray(entry.expectedAmounts)
    ) {
      throw new Error(
        "Chaque entrée du jeu de données doit contenir id, category, sourceText, expectedDates, expectedAmounts et demoDocument.",
      );
    }

    items.push(entry as unknown as EvalDatasetItem);
  }

  return items;
}

interface RecallResult {
  pct: number;
  missing: string[];
}

function recallFacts(
  expected: readonly string[],
  documentText: string,
  kind: "dates" | "amounts",
): RecallResult {
  if (expected.length === 0) {
    return { pct: 100, missing: [] };
  }

  const actual = new Set(extractCriticalFacts(documentText)[kind]);
  const missing = expected.filter((value) => !actual.has(value));

  return {
    pct: round(((expected.length - missing.length) / expected.length) * 100),
    missing,
  };
}

function baseItemResult(
  item: EvalDatasetItem,
  values: {
    initialScore: number;
    finalScore: number;
    refined: boolean;
    documentText: string;
    piiMaskedCount: number;
    piiLeakCount: number;
    latencyMs: number;
    estimatedCostEur: number;
  },
): EvaluationItemResult {
  const dateRecall = recallFacts(item.expectedDates, values.documentText, "dates");
  const amountRecall = recallFacts(
    item.expectedAmounts,
    values.documentText,
    "amounts",
  );

  return {
    id: item.id,
    category: item.category,
    sender: item.sender,
    initialScore: values.initialScore,
    finalScore: values.finalScore,
    refined: values.refined,
    expectedDates: item.expectedDates,
    expectedAmounts: item.expectedAmounts,
    missingDates: dateRecall.missing,
    missingAmounts: amountRecall.missing,
    dateRecallPct: dateRecall.pct,
    amountRecallPct: amountRecall.pct,
    piiMaskedCount: values.piiMaskedCount,
    piiLeakCount: values.piiLeakCount,
    latencyMs: values.latencyMs,
    estimatedCostEur: values.estimatedCostEur,
  };
}

function evaluateDemoItem(item: EvalDatasetItem): EvaluationItemResult {
  const startedAt = Date.now();
  const sourceMask = maskPii(item.sourceText);
  const documentJson = JSON.stringify(item.demoDocument);
  const documentMask = maskPii(documentJson);

  let maskedDocument: FalcDocument;
  try {
    maskedDocument = JSON.parse(documentMask.maskedText) as FalcDocument;
  } catch {
    throw new Error(
      `Le document de démonstration de ${item.id} n'est pas un JSON valide après masquage.`,
    );
  }

  const maskedPayload = `${sourceMask.maskedText}\n${documentMask.maskedText}`;
  const leaks = detectResidualPii(maskedPayload, sourceMask.vault);
  const audit = auditFalcDocument(sourceMask.maskedText, maskedDocument, {
    maskedPayload,
    piiVault: sourceMask.vault,
  });

  return baseItemResult(item, {
    initialScore: audit.score,
    finalScore: audit.score,
    refined: false,
    documentText: JSON.stringify(item.demoDocument),
    piiMaskedCount: sourceMask.matches.length,
    piiLeakCount: leaks.length,
    latencyMs: Math.max(0, Date.now() - startedAt),
    estimatedCostEur: 0,
  });
}

async function evaluateLiveItem(
  item: EvalDatasetItem,
  client: MistralClientLike,
  model: string,
): Promise<EvaluationItemResult> {
  const result = await translateToFalc(
    { text: item.sourceText, piiProtection: true },
    { client, mode: "live", model },
  );

  const piiLeakCount =
    result.initialAudit.stats.piiLeaks +
    (result.refined ? result.finalAudit.stats.piiLeaks : 0);

  return baseItemResult(item, {
    initialScore: result.initialAudit.score,
    finalScore: result.finalAudit.score,
    refined: result.refined,
    documentText: JSON.stringify(result.document),
    piiMaskedCount: result.metrics.piiMaskedCount,
    piiLeakCount,
    latencyMs: result.metrics.latencyMs,
    estimatedCostEur: result.metrics.estimatedCostEur,
  });
}

function aggregateRecall(
  items: readonly EvaluationItemResult[],
  kind: "dates" | "amounts",
): number {
  const totalExpected = items.reduce(
    (sum, item) =>
      sum + (kind === "dates" ? item.expectedDates.length : item.expectedAmounts.length),
    0,
  );

  if (totalExpected === 0) {
    return 100;
  }

  const totalMissing = items.reduce(
    (sum, item) =>
      sum + (kind === "dates" ? item.missingDates.length : item.missingAmounts.length),
    0,
  );

  return round(((totalExpected - totalMissing) / totalExpected) * 100);
}

function buildReport(
  mode: EvalMode,
  model: string,
  items: EvaluationItemResult[],
): EvaluationReport {
  const totalPiiMasked = items.reduce((sum, item) => sum + item.piiMaskedCount, 0);
  const totalPiiLeaks = items.reduce((sum, item) => sum + item.piiLeakCount, 0);
  const refinedCount = items.filter((item) => item.refined).length;

  return {
    mode,
    model,
    count: items.length,
    avgInitialScore: average(items.map((item) => item.initialScore)),
    avgFinalScore: average(items.map((item) => item.finalScore)),
    refinementRatePct: round((refinedCount / items.length) * 100),
    avgRefinementGain: average(
      items.map((item) => item.finalScore - item.initialScore),
    ),
    dateRecallPct: aggregateRecall(items, "dates"),
    amountRecallPct: aggregateRecall(items, "amounts"),
    piiBlockRate:
      totalPiiLeaks === 0
        ? 100
        : round(
            Math.max(
              0,
              100 - (totalPiiLeaks / Math.max(1, totalPiiMasked)) * 100,
            ),
          ),
    totalPiiMasked,
    avgLatencyMs: average(items.map((item) => item.latencyMs)),
    avgCostEur: round(
      items.reduce((sum, item) => sum + item.estimatedCostEur, 0) /
        Math.max(1, items.length),
      6,
    ),
    items,
  };
}

function formatNumber(value: number): string {
  return String(value);
}

export function formatMarkdown(report: EvaluationReport): string {
  const lines: string[] = [
    "# FALC — Proof of Value",
    "",
    `**Mode :** ${report.mode} · **Modèle :** \`${report.model}\` · **Courriers :** ${report.count}`,
    "",
    "| Catégorie | Score initial | Score final | Affiné | Rappel dates | Rappel montants | PII masquées | Fuites PII |",
    "| --- | ---: | ---: | :---: | ---: | ---: | ---: | ---: |",
  ];

  for (const item of report.items) {
    lines.push(
      `| ${item.category} | ${formatNumber(item.initialScore)} | ${formatNumber(item.finalScore)} | ${item.refined ? "oui" : "non"} | ${formatNumber(item.dateRecallPct)} % | ${formatNumber(item.amountRecallPct)} % | ${item.piiMaskedCount} | ${item.piiLeakCount} |`,
    );
  }

  lines.push(
    `| **Total / moyenne** | **${formatNumber(report.avgInitialScore)}** | **${formatNumber(report.avgFinalScore)}** | **${formatNumber(report.refinementRatePct)} %** | **${formatNumber(report.dateRecallPct)} %** | **${formatNumber(report.amountRecallPct)} %** | **${report.totalPiiMasked}** | **${report.items.reduce((sum, item) => sum + item.piiLeakCount, 0)}** |`,
    "",
    `- \`avgInitialScore\` : **${formatNumber(report.avgInitialScore)}**
- \`avgFinalScore\` : **${formatNumber(report.avgFinalScore)}**
- \`refinementRatePct\` : **${formatNumber(report.refinementRatePct)} %**
- \`avgRefinementGain\` : **${formatNumber(report.avgRefinementGain)}**
- \`dateRecallPct\` : **${formatNumber(report.dateRecallPct)} %**
- \`amountRecallPct\` : **${formatNumber(report.amountRecallPct)} %**
- \`piiBlockRate\` : **${formatNumber(report.piiBlockRate)} %**
- \`totalPiiMasked\` : **${report.totalPiiMasked}**
- \`avgLatencyMs\` : **${formatNumber(report.avgLatencyMs)} ms**
- \`avgCostEur\` : **${formatNumber(report.avgCostEur)} €**`,
  );

  return lines.join("\n");
}

/**
 * Runs the 12-letter benchmark and returns aggregate metrics. The JSON report
 * is written to `eval/results.json` unless `outputPath` is empty.
 */
export async function runEvaluation(
  options: RunEvaluationOptions = {},
): Promise<EvaluationReport> {
  loadRootEnv();

  const mode = resolveMode(options);
  const datasetPath = resolveDatasetPath(options.datasetPath);
  const dataset = loadDataset(datasetPath);
  const model =
    mode === "demo" ? DEMO_MODEL : trimmedEnv("MISTRAL_MODEL") || DEFAULT_LIVE_MODEL;

  let liveClient: MistralClientLike | undefined;

  if (mode === "live") {
    liveClient = options.client;

    if (liveClient === undefined) {
      const apiKey = trimmedEnv("MISTRAL_API_KEY");

      if (apiKey.length === 0) {
        throw new Error(
          "MISTRAL_API_KEY est requis pour le mode live. Utilisez `--mode demo` sans clé API.",
        );
      }

      const ocrModel = trimmedEnv("MISTRAL_OCR_MODEL");
      liveClient = createMistralClient(
        apiKey,
        ocrModel.length > 0 ? { model, ocrModel } : { model },
      );
    }
  }

  const items: EvaluationItemResult[] = [];

  for (const item of dataset) {
    if (mode === "demo") {
      items.push(evaluateDemoItem(item));
    } else {
      if (liveClient === undefined) {
        throw new Error("Client Mistral introuvable pour le mode live.");
      }
      items.push(await evaluateLiveItem(item, liveClient, model));
    }
  }

  const report = buildReport(mode, model, items);
  const outputPath = resolveOutputPath(options.outputPath);

  if (outputPath !== null) {
    mkdirSync(path.dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  }

  return report;
}

interface CliOptions {
  mode?: EvalMode;
  outputPath?: string;
}

function parseArgs(argv: readonly string[]): CliOptions {
  const options: CliOptions = {};

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--mode") {
      const value = argv[index + 1];
      if (value !== "demo" && value !== "live") {
        throw new Error("`--mode` attend `demo` ou `live`.");
      }
      options.mode = value;
      index += 1;
      continue;
    }

    if (arg.startsWith("--mode=")) {
      const value = arg.slice("--mode=".length);
      if (value !== "demo" && value !== "live") {
        throw new Error("`--mode` attend `demo` ou `live`.");
      }
      options.mode = value;
      continue;
    }

    if (arg === "--output") {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) {
        throw new Error("`--output` attend un chemin de fichier.");
      }
      options.outputPath = value;
      index += 1;
      continue;
    }

    if (arg.startsWith("--output=")) {
      options.outputPath = arg.slice("--output=".length);
      continue;
    }

    if (arg === "--no-write") {
      options.outputPath = "";
      continue;
    }

    throw new Error(`Option inconnue : ${arg}`);
  }

  return options;
}

async function main(argv: readonly string[]): Promise<void> {
  const cli = parseArgs(argv);
  const report = await runEvaluation({
    mode: cli.mode,
    outputPath: cli.outputPath,
  });

  console.log(formatMarkdown(report));
}

const executedFile = process.argv[1];
const isDirectRun =
  executedFile !== undefined &&
  path.resolve(executedFile) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
