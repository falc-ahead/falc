import { createServer } from "node:http";
import type { Server } from "node:http";
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_FALC_DISCLAIMER,
  type FalcDocument,
  type MistralChatResponse,
  type MistralClientLike,
  type TranslateResult,
} from "@falc/core";

import { createApp } from "../src/app.js";

const INVALID_INPUT_MESSAGE =
  "Veuillez fournir un texte, un fichier (photo/PDF) ou choisir un exemple.";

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

interface HealthPayload {
  ok: boolean;
  mode: "live" | "demo";
  model: string;
  ocrModel: string;
  zeroStorage: boolean;
}

interface SamplePayload {
  id: string;
  label: string;
  sender: string;
  category: string;
  description: string;
  sourceText: string;
}

interface SamplesPayload {
  samples: SamplePayload[];
}

interface ErrorPayload {
  error: string;
}

interface ApiHarness {
  baseUrl: string;
  close: () => Promise<void>;
}

async function startApi(client?: MistralClientLike): Promise<ApiHarness> {
  const app = createApp(client === undefined ? {} : { client });
  const server: Server = createServer(app);

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      resolve();
    });
  });

  const address = server.address();
  if (address === null || typeof address === "string") {
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
    throw new Error("Le serveur de test n'a pas pu obtenir de port éphémère.");
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error === undefined) {
            resolve();
          } else {
            reject(error);
          }
        });
      }),
  };
}

/** Runs one test against an ephemeral API server and always closes it. */
async function withApi(
  client: MistralClientLike | undefined,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const api = await startApi(client);
  try {
    await run(api.baseUrl);
  } finally {
    await api.close();
  }
}

function postJson(
  baseUrl: string,
  path: string,
  body: unknown,
): Promise<Response> {
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function tokenizedLiveDocument(): FalcDocument {
  return {
    title: "Rembourser un trop-perçu",
    sender: "CPAM",
    urgency: "moyenne",
    summary: [
      "Bonjour [NOM_1], vous devez rembourser 486,50 €.",
      "Le paiement est attendu avant le 15 mai 2026.",
      "Votre dossier [NIR_1] est concerné.",
      "Écrivez à [EMAIL_1] pour toute question.",
    ],
    sections: [
      {
        icon: "📄",
        heading: "Ce que vous devez faire",
        lines: [
          "Payez 486,50 € avant le 15 mai 2026.",
          "Votre compte [IBAN_1] ne sera pas débité.",
          "Téléphonez au [TEL_1] si besoin.",
          "Votre adresse est [ADRESSE_1].",
        ],
      },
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
    glossary: [],
    disclaimer: DEFAULT_FALC_DISCLAIMER,
  };
}

interface CapturingClient extends MistralClientLike {
  prompts: string[];
}

function createCapturingClient(document: FalcDocument): CapturingClient {
  const prompts: string[] = [];

  return {
    prompts,
    async extractOcr() {
      throw new Error("OCR inattendu dans ce test.");
    },
    async chatJson(
      _systemPrompt: string,
      userPrompt: string,
    ): Promise<MistralChatResponse> {
      prompts.push(userPrompt);
      return {
        content: JSON.stringify(document),
        promptTokens: 120,
        completionTokens: 80,
        model: "mistral-small-latest",
      };
    },
  };
}

function assertValidFalcDocument(document: FalcDocument): void {
  assert.equal(typeof document.title, "string");
  assert.ok(document.title.trim().length > 0, "le titre doit être non vide");
  assert.ok(
    document.urgency === "haute" ||
      document.urgency === "moyenne" ||
      document.urgency === "basse",
    "l'urgence doit être une valeur FALC connue",
  );
  assert.ok(Array.isArray(document.summary));
  assert.ok(Array.isArray(document.sections));
  assert.ok(document.sections.length > 0, "au moins une section est attendue");

  for (const section of document.sections) {
    assert.equal(typeof section.icon, "string");
    assert.ok(section.heading.trim().length > 0);
    assert.ok(Array.isArray(section.lines));
  }

  assert.ok(Array.isArray(document.actions));
  assert.ok(Array.isArray(document.glossary));
  assert.equal(typeof document.disclaimer, "string");
  assert.ok(document.disclaimer.trim().length > 0);
}

describe("GET /api/health", () => {
  it("reports demo mode, zero storage and the demo model", async () => {
    await withApi(undefined, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/health`);

      assert.equal(response.status, 200);
      const payload = (await response.json()) as HealthPayload;
      assert.equal(payload.ok, true);
      assert.equal(payload.mode, "demo");
      assert.equal(payload.model, "demo-falc-fr");
      assert.equal(payload.ocrModel, "mistral-ocr-latest");
      assert.equal(payload.zeroStorage, true);
    });
  });

  it("reports live mode and the Mistral model when a client is injected", async () => {
    const client = createCapturingClient(tokenizedLiveDocument());

    await withApi(client, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/health`);

      assert.equal(response.status, 200);
      const payload = (await response.json()) as HealthPayload;
      assert.equal(payload.ok, true);
      assert.equal(payload.mode, "live");
      assert.equal(payload.model, "mistral-small-latest");
      assert.equal(payload.zeroStorage, true);
    });
  });
});

describe("GET /api/samples", () => {
  it("returns the 4 French demo letters without their demo documents", async () => {
    await withApi(undefined, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/samples`);

      assert.equal(response.status, 200);
      const payload = (await response.json()) as SamplesPayload;
      assert.ok(Array.isArray(payload.samples));
      assert.equal(payload.samples.length, 4);
      assert.deepEqual(
        payload.samples.map((sample) => sample.id),
        [
          "caf-trop-percu",
          "mdph-pieces",
          "mutuelle-dentaire",
          "hopital-suivi",
        ],
      );

      for (const sample of payload.samples) {
        assert.equal(typeof sample.label, "string");
        assert.ok(sample.label.trim().length > 0);
        assert.equal(typeof sample.sender, "string");
        assert.ok(sample.sender.trim().length > 0);
        assert.equal(typeof sample.category, "string");
        assert.ok(sample.category.trim().length > 0);
        assert.equal(typeof sample.description, "string");
        assert.ok(sample.description.trim().length > 0);
        assert.equal(typeof sample.sourceText, "string");
        assert.match(sample.sourceText, /M(?:adame|onsieur|\.|me)/u);
        assert.equal(
          Object.prototype.hasOwnProperty.call(sample, "demoDocument"),
          false,
          "le document FALC pré-calculé ne doit pas être exposé",
        );
      }
    });
  });
});

describe("POST /api/translate — validation", () => {
  it("rejects an empty body with the documented French message", async () => {
    await withApi(undefined, async (baseUrl) => {
      const response = await postJson(baseUrl, "/api/translate", {});

      assert.equal(response.status, 400);
      const payload = (await response.json()) as ErrorPayload;
      assert.equal(payload.error, INVALID_INPUT_MESSAGE);
    });
  });

  it("rejects blank text, an incomplete file and a non-object body", async () => {
    await withApi(undefined, async (baseUrl) => {
      const bodies: unknown[] = [
        { text: "   \n\t " },
        { fileBase64: "JVBERi0xLjQ=" },
        { sampleId: "   " },
        [],
      ];

      for (const body of bodies) {
        const response = await postJson(baseUrl, "/api/translate", body);
        assert.equal(response.status, 400, JSON.stringify(body));
        const payload = (await response.json()) as ErrorPayload;
        assert.equal(payload.error, INVALID_INPUT_MESSAGE);
      }
    });
  });

  it("rejects custom text in demo mode with a 400 and a key hint", async () => {
    await withApi(undefined, async (baseUrl) => {
      const response = await postJson(baseUrl, "/api/translate", {
        text: LIVE_SOURCE,
        piiProtection: true,
      });

      assert.equal(response.status, 400);
      const payload = (await response.json()) as ErrorPayload;
      assert.match(payload.error, /mode démo|sampleId|MISTRAL_API_KEY|exemple/iu);
    });
  });
});

describe("POST /api/translate — demo mode", () => {
  it("translates the CAF sample and masks French PII locally", async () => {
    await withApi(undefined, async (baseUrl) => {
      const response = await postJson(baseUrl, "/api/translate", {
        sampleId: "caf-trop-percu",
        piiProtection: true,
      });

      assert.equal(response.status, 200);
      const result = (await response.json()) as TranslateResult;

      assertValidFalcDocument(result.document);
      assert.ok(result.finalAudit.score >= 90);
      assert.equal(result.finalAudit.passed, true);
      assert.equal(result.metrics.mode, "demo");
      assert.equal(result.metrics.model, "demo-falc-fr");
      assert.ok(result.metrics.piiMaskedCount > 0);
      assert.ok(result.metrics.piiMaskedTypes.includes("PERSON"));

      const serialized = JSON.stringify(result.document);
      assert.doesNotMatch(serialized, /\[[A-Z]+_\d+\]/u);
      assert.ok(serialized.includes(LIVE_NAME));
    });
  });
});

describe("POST /api/translate — live mode", () => {
  it("masks PII before the Mistral call and restores it afterwards", async () => {
    const client = createCapturingClient(tokenizedLiveDocument());

    await withApi(client, async (baseUrl) => {
      const response = await postJson(baseUrl, "/api/translate", {
        text: LIVE_SOURCE,
        piiProtection: true,
      });

      assert.equal(response.status, 200);
      const result = (await response.json()) as TranslateResult;

      assert.equal(result.metrics.mode, "live");
      assert.equal(result.metrics.model, "mistral-small-latest");
      assert.ok(result.metrics.piiMaskedCount >= 4);
      assert.ok(client.prompts.length >= 1);

      for (const prompt of client.prompts) {
        for (const raw of [LIVE_NAME, LIVE_NIR, LIVE_IBAN, LIVE_EMAIL]) {
          assert.ok(
            !prompt.includes(raw),
            `le prompt Mistral ne doit jamais contenir « ${raw} »`,
          );
        }
        assert.ok(prompt.includes("[NOM_1]"));
        assert.ok(prompt.includes("[IBAN_1]"));
      }

      const serialized = JSON.stringify(result.document);
      for (const raw of [
        LIVE_NAME,
        LIVE_NIR,
        LIVE_IBAN,
        LIVE_EMAIL,
        LIVE_PHONE,
        LIVE_ADDRESS,
      ]) {
        assert.ok(
          serialized.includes(raw),
          `le document final doit restaurer « ${raw} »`,
        );
      }
    });
  });

  it("returns a sanitized 502 when the upstream client fails", async () => {
    const client: MistralClientLike = {
      async extractOcr() {
        throw new Error("OCR Mistral indisponible (HTTP 503).");
      },
      async chatJson() {
        throw new Error(
          `La génération FALC a échoué (HTTP 503). Document : ${LIVE_NAME} — ${LIVE_NIR}`,
        );
      },
    };

    await withApi(client, async (baseUrl) => {
      const response = await postJson(baseUrl, "/api/translate", {
        text: LIVE_SOURCE,
        piiProtection: true,
      });

      assert.equal(response.status, 502);
      const payload = (await response.json()) as ErrorPayload;
      assert.equal(typeof payload.error, "string");
      assert.ok(payload.error.length > 0);
      assert.ok(!payload.error.includes(LIVE_NAME));
      assert.ok(!payload.error.includes(LIVE_NIR));
    });
  });
});
