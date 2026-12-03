import cors from "cors";
import express from "express";
import {
  SAMPLE_LETTERS,
  getSampleById,
  maskPii,
  translateToFalc,
} from "@falc/core";
import type { MistralClientLike, TranslateInput } from "@falc/core";

/**
 * Zero-storage Express application for FALC translation.
 *
 * The document text, the OCR payload and the PII vault only live in RAM for the
 * duration of a request. This module never logs request bodies, headers,
 * document text or PII.
 */

export interface CreateAppOptions {
  client?: MistralClientLike;
  model?: string;
  ocrModel?: string;
}

const INVALID_INPUT_MESSAGE =
  "Veuillez fournir un texte, un fichier (photo/PDF) ou choisir un exemple.";

const GENERIC_ERROR_MESSAGE =
  "Une erreur interne est survenue. Veuillez réessayer dans quelques instants.";

const GENERIC_UPSTREAM_MESSAGE =
  "Le service Mistral n'a pas pu traiter le document. Veuillez réessayer dans quelques instants.";

const MAX_ERROR_MESSAGE_LENGTH = 300;

/** Errors raised by the local pipeline itself (safe, curated messages). */
const INPUT_ERROR_PATTERN =
  /Aucun document à traduire|MISTRAL_API_KEY|mode démo|exemple|sampleId|Format de fichier non pris en charge/iu;

const UPSTREAM_ERROR_PATTERN =
  /Mistral|OCR|LLM|JSON|génération|réponse|document FALC/iu;

/**
 * Marks an error as coming from the Mistral/OCR client so the route answers
 * with a 502, even when the client implementation is injected in tests.
 */
class UpstreamServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UpstreamServiceError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function trimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** A body is usable when it carries a sample, some text, or a complete file. */
function hasUsableInput(body: unknown): body is TranslateInput {
  if (!isRecord(body)) {
    return false;
  }

  const sampleId = trimmedString(body["sampleId"]);
  const text = trimmedString(body["text"]);
  const fileBase64 = trimmedString(body["fileBase64"]);
  const mimeType = trimmedString(body["mimeType"]);

  return (
    sampleId.length > 0 ||
    text.length > 0 ||
    (fileBase64.length > 0 && mimeType.length > 0)
  );
}

function toUpstreamServiceError(error: unknown): UpstreamServiceError {
  if (error instanceof UpstreamServiceError) {
    return error;
  }

  const message =
    error instanceof Error && error.message.trim().length > 0
      ? error.message.trim()
      : "Le service Mistral a renvoyé une erreur inattendue.";

  return new UpstreamServiceError(message);
}

/**
 * Wraps an injected client so any transport failure is tagged as upstream.
 * Prompts are forwarded untouched: the local PII airlock stays in the pipeline.
 */
function guardUpstreamClient(client: MistralClientLike): MistralClientLike {
  return {
    async extractOcr(base64: string, mimeType: string) {
      try {
        return await client.extractOcr(base64, mimeType);
      } catch (error) {
        throw toUpstreamServiceError(error);
      }
    },
    async chatJson(systemPrompt: string, userPrompt: string) {
      try {
        return await client.chatJson(systemPrompt, userPrompt);
      } catch (error) {
        throw toUpstreamServiceError(error);
      }
    },
  };
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.trim();
  }

  return GENERIC_ERROR_MESSAGE;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

/**
 * Removes every PII value detected in the request source from an error
 * message. This is the last line of defence against an upstream client that
 * echoes document content in its errors.
 */
function redactKnownSourcePii(message: string, sourceText: string): string {
  const trimmedSource = sourceText.trim();
  if (trimmedSource.length === 0) {
    return message;
  }

  const originals = new Set<string>();
  for (const match of maskPii(trimmedSource).matches) {
    const original = match.original.trim();
    if (original.length >= 3) {
      originals.add(original);
    }
  }

  let redacted = message;
  for (const original of [...originals].sort((a, b) => b.length - a.length)) {
    redacted = redacted.replace(
      new RegExp(escapeRegExp(original), "giu"),
      "[masqué]",
    );
  }

  return redacted;
}

function sanitizeErrorMessage(message: string): string {
  const cleaned = message
    .replace(/Bearer\s+[^\s,;]+/giu, "Bearer [masqué]")
    .replace(/\b(?:sk|pk|api)[-_][A-Za-z0-9_-]{8,}\b/giu, "[clé masquée]")
    .replace(/\b[A-Za-z0-9_-]{40,}\b/gu, "[valeur masquée]")
    .replace(/[\r\n\t]+/gu, " ")
    .replace(/\s{2,}/gu, " ")
    .trim();

  if (cleaned.length === 0) {
    return GENERIC_ERROR_MESSAGE;
  }

  return cleaned.length > MAX_ERROR_MESSAGE_LENGTH
    ? `${cleaned.slice(0, MAX_ERROR_MESSAGE_LENGTH)}…`
    : cleaned;
}

function safeErrorMessage(error: unknown, sourceText: string): string {
  const raw = errorMessage(error);

  if (error instanceof UpstreamServiceError && sourceText.trim().length === 0) {
    // Without the source text we cannot prove the message is PII-free.
    return GENERIC_UPSTREAM_MESSAGE;
  }

  const withoutKnownPii = redactKnownSourcePii(raw, sourceText);
  const patternMask = maskPii(withoutKnownPii);
  const scrubbed =
    patternMask.matches.length > 0 ? patternMask.maskedText : withoutKnownPii;

  return sanitizeErrorMessage(scrubbed);
}

function resolveErrorStatus(error: unknown): number {
  if (error instanceof UpstreamServiceError) {
    return 502;
  }

  const message = errorMessage(error);

  if (INPUT_ERROR_PATTERN.test(message)) {
    return 400;
  }

  if (UPSTREAM_ERROR_PATTERN.test(message)) {
    return 502;
  }

  return 500;
}

function resolveSourceText(input: TranslateInput): string {
  if (typeof input.text === "string" && input.text.trim().length > 0) {
    return input.text;
  }

  if (typeof input.sampleId === "string") {
    return getSampleById(input.sampleId.trim())?.sourceText ?? "";
  }

  return "";
}

function isJsonParseError(error: unknown): boolean {
  return isRecord(error) && error["type"] === "entity.parse.failed";
}

function bodyParserStatus(error: unknown): number {
  if (isRecord(error) && typeof error["status"] === "number") {
    return error["status"];
  }

  return 0;
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const mode: "live" | "demo" =
    options.client === undefined ? "demo" : "live";
  const model =
    options.model ?? (mode === "live" ? "mistral-small-latest" : "demo-falc-fr");
  const ocrModel = options.ocrModel ?? "mistral-ocr-latest";
  const client =
    options.client === undefined
      ? undefined
      : guardUpstreamClient(options.client);

  const app = express();

  app.use(cors());
  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", (_req, res) => {
    res.status(200).json({
      ok: true,
      mode,
      model,
      ocrModel,
      zeroStorage: true,
    });
  });

  app.get("/api/samples", (_req, res) => {
    res.status(200).json({
      samples: SAMPLE_LETTERS.map(
        ({ id, label, sender, category, description, sourceText }) => ({
          id,
          label,
          sender,
          category,
          description,
          sourceText,
        }),
      ),
    });
  });

  app.post("/api/translate", async (req, res) => {
    if (!hasUsableInput(req.body)) {
      res.status(400).json({ error: INVALID_INPUT_MESSAGE });
      return;
    }

    const input = req.body as TranslateInput;

    try {
      const result = await translateToFalc(input, { client, mode, model });
      res.status(200).json(result);
    } catch (error) {
      const status = resolveErrorStatus(error);
      res.status(status).json({
        error:
          status === 500
            ? GENERIC_ERROR_MESSAGE
            : safeErrorMessage(error, resolveSourceText(input)),
      });
    }
  });

  app.use((_req, res) => {
    res.status(404).json({ error: "Route introuvable." });
  });

  app.use(
    (
      error: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (res.headersSent) {
        next(error);
        return;
      }

      if (isJsonParseError(error)) {
        res
          .status(400)
          .json({ error: "Le corps de la requête doit être un JSON valide." });
        return;
      }

      if (bodyParserStatus(error) === 413) {
        res.status(413).json({
          error: "Le fichier envoyé est trop volumineux (limite : 15 Mo).",
        });
        return;
      }

      res.status(500).json({ error: GENERIC_ERROR_MESSAGE });
    },
  );

  return app;
}
