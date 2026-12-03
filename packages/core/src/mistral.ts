import type { MistralChatResponse, MistralClientLike } from "./types.js";

/**
 * Mistral API client.
 *
 * Everything stays in memory: the API key, the document and the responses are
 * never logged or persisted. Error messages deliberately exclude the document
 * text and the API key.
 */

export interface MistralClientConfig {
  model?: string;
  ocrModel?: string;
  baseUrl?: string;
}

const DEFAULT_BASE_URL = "https://api.mistral.ai";
const DEFAULT_MODEL = "mistral-small-latest";
const DEFAULT_OCR_MODEL = "mistral-ocr-latest";

const RETRY_DELAY_MS = 600;
const MAX_CHAT_ATTEMPTS = 2;

interface ModelPricing {
  /** EUR per 1 000 prompt tokens. */
  promptPer1k: number;
  /** EUR per 1 000 completion tokens. */
  completionPer1k: number;
}

const SMALL_PRICING: ModelPricing = {
  promptPer1k: 0.0001,
  completionPer1k: 0.0003,
};

const MEDIUM_PRICING: ModelPricing = {
  promptPer1k: 0.0004,
  completionPer1k: 0.0012,
};

const LARGE_PRICING: ModelPricing = {
  promptPer1k: 0.0008,
  completionPer1k: 0.0024,
};

function pricingForModel(model: string): ModelPricing {
  const normalized = model.toLowerCase();

  if (normalized.includes("large")) {
    return LARGE_PRICING;
  }
  if (normalized.includes("medium") || normalized.includes("magistral")) {
    return MEDIUM_PRICING;
  }

  return SMALL_PRICING;
}

function safeTokenCount(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Estimates the EUR cost of a Mistral call from its token usage.
 * The result is rounded to 6 decimals (EUR micro-units).
 */
export function estimateCostEur(
  promptTokens: number,
  completionTokens: number,
  model = DEFAULT_MODEL,
): number {
  const pricing = pricingForModel(model);
  const promptCost = (safeTokenCount(promptTokens) / 1000) * pricing.promptPer1k;
  const completionCost =
    (safeTokenCount(completionTokens) / 1000) * pricing.completionPer1k;

  return Math.round((promptCost + completionCost) * 1e6) / 1e6;
}

interface JsonHttpResult {
  ok: boolean;
  status: number;
  body: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function stripBase64Prefix(base64: string): string {
  return base64.replace(/^data:[^;,]*;base64,/iu, "").trim();
}

function normalizeMimeType(mimeType: string): string {
  return mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
}

function buildOcrDocument(
  base64: string,
  mimeType: string,
): Record<string, unknown> {
  const normalizedMime = normalizeMimeType(mimeType);
  const dataUrl = `data:${normalizedMime};base64,${stripBase64Prefix(base64)}`;

  if (normalizedMime === "application/pdf") {
    return { type: "document_url", document_url: dataUrl };
  }

  if (normalizedMime.startsWith("image/")) {
    return { type: "image_url", image_url: dataUrl };
  }

  throw new Error(
    `Format de fichier non pris en charge pour l'OCR : « ${mimeType} ». Utilisez un PDF ou une image.`,
  );
}

function readChatResponse(
  body: unknown,
  fallbackModel: string,
): MistralChatResponse {
  if (!isRecord(body) || !Array.isArray(body.choices) || body.choices.length === 0) {
    throw new Error(
      "La réponse Mistral est invalide : aucun résultat de génération n'a été renvoyé.",
    );
  }

  const firstChoice = body.choices[0];
  const message = isRecord(firstChoice) ? firstChoice.message : undefined;
  const content = isRecord(message) ? message.content : undefined;

  if (typeof content !== "string" || content.trim().length === 0) {
    throw new Error(
      "La réponse Mistral est vide : aucun contenu FALC n'a été généré.",
    );
  }

  const usage = isRecord(body.usage) ? body.usage : {};
  const promptTokens =
    typeof usage.prompt_tokens === "number" ? usage.prompt_tokens : 0;
  const completionTokens =
    typeof usage.completion_tokens === "number" ? usage.completion_tokens : 0;
  const responseModel =
    typeof body.model === "string" && body.model.trim().length > 0
      ? body.model
      : fallbackModel;

  return {
    content,
    promptTokens,
    completionTokens,
    model: responseModel,
  };
}

function readOcrText(body: unknown): string {
  if (!isRecord(body) || !Array.isArray(body.pages)) {
    return "";
  }

  return body.pages
    .map((page) => {
      if (!isRecord(page) || typeof page.markdown !== "string") {
        return "";
      }
      return page.markdown.trim();
    })
    .filter((page) => page.length > 0)
    .join("\n\n");
}

/**
 * Creates a live Mistral client backed by the Node 24 native `fetch`.
 */
export function createMistralClient(
  apiKey: string,
  config: MistralClientConfig = {},
): MistralClientLike {
  const trimmedKey = typeof apiKey === "string" ? apiKey.trim() : "";

  if (trimmedKey.length === 0) {
    throw new Error(
      "La clé API Mistral (MISTRAL_API_KEY) est manquante ou vide. Renseignez-la pour utiliser le mode live.",
    );
  }

  const configuredBaseUrl = (config.baseUrl ?? DEFAULT_BASE_URL)
    .trim()
    .replace(/\/+$/u, "");
  const baseUrl =
    configuredBaseUrl.length > 0 ? configuredBaseUrl : DEFAULT_BASE_URL;
  const model = (config.model ?? DEFAULT_MODEL).trim() || DEFAULT_MODEL;
  const ocrModel = (config.ocrModel ?? DEFAULT_OCR_MODEL).trim() || DEFAULT_OCR_MODEL;

  async function requestJson(
    path: string,
    payload: Record<string, unknown>,
  ): Promise<JsonHttpResult> {
    let response: Response;

    try {
      response = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${trimmedKey}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
      });
    } catch {
      throw new Error(
        "Impossible de joindre l'API Mistral. Vérifiez votre connexion réseau puis réessayez.",
      );
    }

    let body: unknown = null;
    try {
      const raw = await response.text();
      if (raw.trim().length > 0) {
        try {
          body = JSON.parse(raw);
        } catch {
          body = null;
        }
      }
    } catch {
      body = null;
    }

    return { ok: response.ok, status: response.status, body };
  }

  return {
    async extractOcr(
      base64: string,
      mimeType: string,
    ): Promise<{ text: string; latencyMs: number }> {
      const startedAt = Date.now();
      const document = buildOcrDocument(base64, mimeType);
      const result = await requestJson("/v1/ocr", {
        model: ocrModel,
        document,
      });

      if (!result.ok) {
        throw new Error(
          `L'OCR Mistral a échoué (HTTP ${result.status}). Vérifiez le document puis réessayez.`,
        );
      }

      const text = readOcrText(result.body);
      if (text.length === 0) {
        throw new Error(
          "L'OCR Mistral n'a renvoyé aucun texte exploitable pour ce document.",
        );
      }

      return {
        text,
        latencyMs: Math.max(0, Date.now() - startedAt),
      };
    },

    async chatJson(
      systemPrompt: string,
      userPrompt: string,
    ): Promise<MistralChatResponse> {
      const payload = {
        model,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      };

      let lastStatus = 0;

      for (let attempt = 0; attempt < MAX_CHAT_ATTEMPTS; attempt += 1) {
        const result = await requestJson("/v1/chat/completions", payload);

        if (result.ok) {
          return readChatResponse(result.body, model);
        }

        lastStatus = result.status;

        if (
          attempt === 0 &&
          (result.status === 429 || result.status >= 500)
        ) {
          await delay(RETRY_DELAY_MS);
          continue;
        }

        break;
      }

      throw new Error(
        `La génération FALC a échoué (HTTP ${lastStatus}). Vérifiez la configuration Mistral puis réessayez.`,
      );
    },
  };
}
