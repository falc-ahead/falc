import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_FALC_DISCLAIMER,
  auditFalcDocument,
  detectResidualPii,
  extractCriticalFacts,
  maskPii,
} from "@falc/core";
import type { FalcDocument } from "@falc/core";

import { runEvaluation } from "../run-eval.js";

interface DatasetItem {
  id: string;
  category: string;
  sender: string;
  sourceText: string;
  expectedDates: string[];
  expectedAmounts: string[];
  expectedPiiCount: number;
  demoDocument: FalcDocument;
}

const EXPECTED_CATEGORIES = [
  "caf",
  "mdph",
  "cpam",
  "dgfip",
  "mutuelle",
  "hopital",
  "bailleur",
  "edf",
  "france-travail",
  "assurance-auto",
  "mairie",
  "banque",
] as const;

function loadDataset(): DatasetItem[] {
  const raw = readFileSync(new URL("../dataset.json", import.meta.url), "utf8");
  return JSON.parse(raw) as DatasetItem[];
}

describe("eval/dataset.json — 12-letter proof of value corpus", () => {
  const dataset = loadDataset();

  it("contains exactly 12 unique letters covering all 12 domains", () => {
    assert.equal(dataset.length, 12);

    const ids = dataset.map((item) => item.id);
    assert.equal(new Set(ids).size, 12, "ids must be unique");

    const categories = dataset.map((item) => item.category);
    assert.equal(new Set(categories).size, 12, "categories must be unique");
    assert.deepEqual([...categories].sort(), [...EXPECTED_CATEGORIES].sort());
  });

  for (const item of dataset) {
    it(`${item.id} (${item.category}) is realistic and FALC-compliant`, () => {
      assert.ok(item.id.trim().length > 0);
      assert.ok(item.sender.trim().length > 0);
      assert.ok(item.sourceText.trim().length > 80, "sourceText is too short");
      assert.ok(item.expectedPiiCount >= 2);
      assert.equal(
        item.demoDocument.disclaimer,
        DEFAULT_FALC_DISCLAIMER,
        "demoDocument must carry the exact FALC disclaimer",
      );

      const expectedFactCount =
        item.expectedDates.length + item.expectedAmounts.length;
      assert.ok(expectedFactCount >= 1, "expected facts are missing");

      const facts = extractCriticalFacts(item.sourceText);
      assert.deepEqual(facts.dates, item.expectedDates);
      assert.deepEqual(facts.amounts, item.expectedAmounts);

      const masked = maskPii(item.sourceText);
      assert.ok(
        masked.matches.length >= item.expectedPiiCount,
        `only ${masked.matches.length} PII matches, expected ${item.expectedPiiCount}`,
      );
      assert.deepEqual(detectResidualPii(masked.maskedText, masked.vault), []);

      const audit = auditFalcDocument(item.sourceText, item.demoDocument);
      assert.ok(
        audit.score >= 90,
        `demo score ${audit.score} is below 90`,
      );
      assert.equal(audit.passed, true);
    });
  }
});

describe("runEvaluation — deterministic demo mode", () => {
  it("scores all 12 letters without writing outside the eval results path", async () => {
    const report = await runEvaluation({ mode: "demo", outputPath: "" });

    assert.equal(report.count, 12);
    assert.equal(report.piiBlockRate, 100);
    assert.equal(report.dateRecallPct, 100);
    assert.equal(report.amountRecallPct, 100);
    assert.ok(report.avgFinalScore >= 90);
    assert.equal(report.items.length, 12);
    assert.ok(report.items.every((item) => item.piiLeakCount === 0));
  });
});
