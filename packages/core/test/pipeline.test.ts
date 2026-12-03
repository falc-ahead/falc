import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_FALC_DISCLAIMER,
  SAMPLE_LETTERS,
  auditFalcDocument,
  buildRefinePrompt,
  estimateCostEur,
  getSampleById,
  translateToFalc,
} from "../src/index.js";
import type {
  FalcDocument,
  MistralChatResponse,
  MistralClientLike,
} from "../src/types.js";

const LIVE_NAME = "Claire Dupont";
const LIVE_NIR = "2 85 07 69 114 231 42";
const LIVE_IBAN = "FR76 3000 6000 0112 3456 7890 189";
const LIVE_EMAIL = "claire.dupont@example.fr";
const LIVE_PHONE = "06 12 34 56 78";
const LIVE_ADDRESS = "14 rue des Lilas, 69003 Lyon";

const LIVE_SOURCE = [
  `Madame ${LIVE_NAME}`,
  `NIR : ${LIVE_NIR}`,
  `IBAN : ${LIVE_IBAN}`,
  `Courriel : ${LIVE_EMAIL}`,
  `Téléphone : ${LIVE_PHONE}`,
  `Adresse : ${LIVE_ADDRESS}`,
  "",
  "Votre trop-perçu de 486,50 € doit être remboursé avant le 15 mai 2026.",
].join("\n");

const REFINE_SOURCE =
  "Votre trop-perçu de 486,50 € doit être remboursé avant le 15 mai 2026.";

function baseDoc(overrides: Partial<FalcDocument> = {}): FalcDocument {
  return {
    title: "Rembourser un trop-perçu",
    sender: "CPAM",
    urgency: "moyenne",
    summary: [
      "Vous devez rembourser 486,50 €.",
      "Le paiement est attendu avant le 15 mai 2026.",
    ],
    sections: [
      {
        icon: "📄",
        heading: "Ce que vous devez faire",
        lines: ["Envoyez votre paiement rapidement."],
      },
    ],
    actions: [
      {
        id: "action-1",
        label: "Payer le trop-perçu",
        deadline: "15/05/2026",
        contact: null,
        requiredDocs: [],
      },
    ],
    glossary: [],
    disclaimer: DEFAULT_FALC_DISCLAIMER,
    ...overrides,
  };
}

/** Clean live document that keeps the masked PII tokens for unmasking. */
function tokenizedDoc(): FalcDocument {
  return baseDoc({
    summary: [
      "Bonjour [NOM_1], votre dossier [NIR_1] est complet.",
      "Vous devez rembourser 486,50 €.",
      "Le paiement est attendu avant le 15 mai 2026.",
      "Votre compte [IBAN_1] ne sera pas débité.",
      "Écrivez à [EMAIL_1] pour toute question.",
    ],
    actions: [
      {
        id: "action-1",
        label: "Payer le trop-perçu",
        deadline: "15/05/2026",
        contact: "[EMAIL_1]",
        requiredDocs: [],
      },
    ],
  });
}

/** First LLM draft: missing date + missing amount + a 30-word sentence. */
function firstDraftDoc(): FalcDocument {
  return baseDoc({
    title: "Votre dossier",
    summary: [
      "Nous avons étudié votre dossier et nous vous informons que vous devez rembourser la somme demandée dans les plus brefs délais afin de régulariser votre situation auprès de notre organisme.",
      "Votre dossier sera transmis au service concerné.",
    ],
    actions: [],
  });
}

function jsonResponse(doc: FalcDocument): MistralChatResponse {
  return {
    content: JSON.stringify(doc),
    promptTokens: 90,
    completionTokens: 50,
    model: "mistral-small-latest",
  };
}

function mockClient(
  responses: FalcDocument[],
  onChat?: (systemPrompt: string, userPrompt: string) => void,
): MistralClientLike & { chatCalls: number; prompts: string[] } {
  let index = 0;
  const client = {
    chatCalls: 0,
    prompts: [] as string[],
    async extractOcr() {
      return { text: "", latencyMs: 0 };
    },
    async chatJson(systemPrompt: string, userPrompt: string) {
      client.chatCalls += 1;
      client.prompts.push(userPrompt);
      onChat?.(systemPrompt, userPrompt);

      const doc = responses[Math.min(index, responses.length - 1)];
      index += 1;
      if (doc === undefined) {
        throw new Error("Aucune réponse mock configurée.");
      }
      return jsonResponse(doc);
    },
  };

  return client;
}

describe("SAMPLE_LETTERS — the 4 French demo letters", () => {
  it("exposes exactly the 4 expected demo samples", () => {
    assert.equal(SAMPLE_LETTERS.length, 4);
    assert.deepEqual(
      SAMPLE_LETTERS.map((sample) => sample.id),
      [
        "caf-trop-percu",
        "mdph-pieces",
        "mutuelle-dentaire",
        "hopital-suivi",
      ],
    );
  });

  it("scores every demo document at least 90 and passes the real auditor", () => {
    for (const sample of SAMPLE_LETTERS) {
      const report = auditFalcDocument(sample.sourceText, sample.demoDocument);

      assert.ok(
        report.score >= 90,
        `${sample.id} : score ${report.score}, violations ${JSON.stringify(report.violations)}`,
      );
      assert.equal(report.passed, true, `${sample.id} doit passer l'audit`);
      assert.equal(report.stats.piiLeaks, 0);
    }
  });

  it("uses the exact FALC disclaimer in every demo document", () => {
    for (const sample of SAMPLE_LETTERS) {
      assert.equal(sample.demoDocument.disclaimer, DEFAULT_FALC_DISCLAIMER);
    }
  });

  it("ships realistic French PII in every source letter", () => {
    for (const sample of SAMPLE_LETTERS) {
      assert.match(
        `${sample.sender}\n${sample.sourceText}`,
        /M(?:adame|onsieur|\.|me)/,
        `${sample.id} doit contenir une civilité`,
      );
      assert.match(sample.sourceText, /\d{4}/, `${sample.id} doit contenir une date`);
    }
  });

  it("looks samples up by id", () => {
    assert.equal(getSampleById("caf-trop-percu")?.id, "caf-trop-percu");
    assert.equal(getSampleById("mdph-pieces")?.id, "mdph-pieces");
    assert.equal(getSampleById("inconnu"), undefined);
  });
});

describe("estimateCostEur", () => {
  it("returns a positive, cleanly rounded estimate for a small model", () => {
    const cost = estimateCostEur(1000, 1000);

    assert.ok(cost > 0);
    assert.equal(cost, Math.round(cost * 1e6) / 1e6);
  });

  it("is free for zero tokens and more expensive for a larger model", () => {
    assert.equal(estimateCostEur(0, 0), 0);
    assert.ok(
      estimateCostEur(1000, 1000, "mistral-large-latest") >
        estimateCostEur(1000, 1000, "mistral-small-latest"),
    );
  });
});

describe("buildRefinePrompt", () => {
  it("lists every violation, the previous JSON and the placeholder rule", () => {
    const previous = firstDraftDoc();
    const audit = auditFalcDocument(REFINE_SOURCE, previous);
    const prompt = buildRefinePrompt(REFINE_SOURCE, previous, audit);

    assert.match(prompt, /MISSING_DATE/);
    assert.match(prompt, /MISSING_AMOUNT/);
    assert.match(prompt, /SENTENCE_TOO_LONG/);
    assert.ok(prompt.includes("486,50 €"));
    assert.ok(prompt.includes("2026-05-15"));
    assert.match(prompt, /\[TOKEN_N\]/);
    assert.ok(prompt.includes(JSON.stringify(previous.title)));
  });
});

describe("translateToFalc — demo mode", () => {
  it("runs the real PII airlock and auditor without any API key", async () => {
    const result = await translateToFalc({ sampleId: "caf-trop-percu" });

    assert.equal(result.metrics.mode, "demo");
    assert.equal(result.metrics.model, "demo-falc-fr");
    assert.equal(result.refined, false);
    assert.ok(result.metrics.piiMaskedCount > 0);
    assert.ok(result.metrics.piiMaskedTypes.includes("PERSON"));
    assert.ok(result.metrics.piiMaskedTypes.includes("EMAIL"));
    assert.ok(result.initialAudit.score >= 90);
    assert.equal(result.initialAudit.stats.piiLeaks, 0);
    assert.deepEqual(result.finalAudit, result.initialAudit);

    const serialized = JSON.stringify(result.document);
    assert.doesNotMatch(serialized, /\[[A-Z]+_\d+\]/);
    assert.ok(serialized.includes("Claire Dupont"));
    assert.ok(serialized.includes("04 72 00 12 34"));
    assert.ok(serialized.includes("caf-trop-percu@example.fr"));
  });

  it("skips masking when piiProtection is explicitly false", async () => {
    const result = await translateToFalc({
      sampleId: "caf-trop-percu",
      piiProtection: false,
    });

    assert.equal(result.metrics.mode, "demo");
    assert.equal(result.metrics.piiMaskedCount, 0);
    assert.deepEqual(result.metrics.piiMaskedTypes, []);
  });

  it("honours an explicit demo mode even when a client is supplied", async () => {
    const client = mockClient([baseDoc()]);
    const result = await translateToFalc(
      { sampleId: "mdph-pieces" },
      { client, mode: "demo" },
    );

    assert.equal(result.metrics.mode, "demo");
    assert.equal(client.chatCalls, 0);
  });
});

describe("translateToFalc — live mode", () => {
  it("never sends raw PII to Mistral and restores it in the final document", async () => {
    const client = mockClient([tokenizedDoc()]);
    const result = await translateToFalc({ text: LIVE_SOURCE }, { client });

    assert.equal(client.chatCalls, 1);
    const sentPrompt = client.prompts[0] ?? "";

    for (const raw of [LIVE_NAME, LIVE_NIR, LIVE_IBAN, LIVE_EMAIL]) {
      assert.ok(
        !sentPrompt.includes(raw),
        `le prompt ne doit jamais contenir « ${raw} »`,
      );
    }
    assert.ok(sentPrompt.includes("[NOM_1]"));
    assert.ok(sentPrompt.includes("[IBAN_1]"));

    const serialized = JSON.stringify(result.document);
    assert.ok(serialized.includes(LIVE_NAME));
    assert.ok(serialized.includes(LIVE_NIR));
    assert.ok(serialized.includes(LIVE_IBAN));
    assert.ok(serialized.includes(LIVE_EMAIL));

    assert.equal(result.metrics.mode, "live");
    assert.equal(result.metrics.model, "mistral-small-latest");
    assert.ok(result.metrics.piiMaskedCount >= 4);
    assert.ok(result.metrics.piiMaskedTypes.includes("PERSON"));
    assert.ok(result.metrics.piiMaskedTypes.includes("NIR"));
    assert.ok(result.metrics.piiMaskedTypes.includes("IBAN"));
    assert.ok(result.metrics.piiMaskedTypes.includes("EMAIL"));
    assert.equal(result.initialAudit.stats.piiLeaks, 0);
    assert.equal(result.refined, false);
    assert.equal(result.metrics.estimatedCostEur > 0, true);
  });

  it("refines once when the first draft scores below 85", async () => {
    const client = mockClient([firstDraftDoc(), baseDoc()]);
    const result = await translateToFalc({ text: REFINE_SOURCE }, { client });

    assert.equal(client.chatCalls, 2);
    assert.equal(result.refined, true);
    assert.ok(result.initialAudit.score < 85);
    assert.ok(result.finalAudit.score > result.initialAudit.score);
    assert.ok(result.finalAudit.score >= 90);

    const refinePrompt = client.prompts[1] ?? "";
    assert.match(refinePrompt, /MISSING_DATE/);
    assert.match(refinePrompt, /MISSING_AMOUNT/);
    assert.match(refinePrompt, /SENTENCE_TOO_LONG/);
    assert.match(refinePrompt, /\[TOKEN_N\]/);

    assert.ok(result.metrics.refineMs >= 0);
    assert.ok(result.metrics.writerMs >= 0);
  });

  it("never performs a third call when the refined draft still scores below 85", async () => {
    const client = mockClient([firstDraftDoc(), firstDraftDoc()]);
    const result = await translateToFalc({ text: REFINE_SOURCE }, { client });

    assert.equal(client.chatCalls, 2);
    assert.equal(result.refined, true);
    assert.ok(result.finalAudit.score < 85);
    assert.equal(result.finalAudit.score, result.initialAudit.score);
  });

  it("runs OCR before masking and translating when a file is supplied", async () => {
    const ocrText = REFINE_SOURCE;
    const calls: string[] = [];
    const client: MistralClientLike = {
      async extractOcr(base64, mimeType) {
        calls.push("ocr");
        assert.equal(base64, "JVBERi0xLjQ=");
        assert.equal(mimeType, "application/pdf");
        return { text: ocrText, latencyMs: 12 };
      },
      async chatJson(systemPrompt, userPrompt) {
        calls.push("chat");
        assert.ok(!userPrompt.includes(LIVE_NAME));
        return jsonResponse(baseDoc());
      },
    };

    const result = await translateToFalc(
      { fileBase64: "JVBERi0xLjQ=", mimeType: "application/pdf" },
      { client },
    );

    assert.deepEqual(calls, ["ocr", "chat"]);
    assert.equal(result.sourceText, ocrText);
    assert.ok(result.metrics.ocrMs >= 0);
    assert.equal(result.metrics.mode, "live");
  });

  it("skips masking when piiProtection is false", async () => {
    const client = mockClient([tokenizedDoc()]);
    const result = await translateToFalc(
      { text: LIVE_SOURCE, piiProtection: false },
      { client },
    );

    assert.equal(result.metrics.piiMaskedCount, 0);
    assert.deepEqual(result.metrics.piiMaskedTypes, []);
    assert.ok((client.prompts[0] ?? "").includes(LIVE_NAME));
  });

  it("throws a descriptive French error when no client is available for custom text", async () => {
    await assert.rejects(
      () => translateToFalc({ text: "Un courrier personnalisé." }),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /MISTRAL_API_KEY/);
        assert.match(error.message, /exemple/i);
        return true;
      },
    );
  });

  it("throws when the input contains no usable document", async () => {
    await assert.rejects(
      () => translateToFalc({}),
      /Aucun document|texte|fichier/i,
    );
  });
});
