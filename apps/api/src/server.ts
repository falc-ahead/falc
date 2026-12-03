import { existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";

import { createMistralClient } from "@falc/core";

import { createApp } from "./app.js";

/**
 * Zero-storage API entry point.
 *
 * No `.env` file is required: without `MISTRAL_API_KEY` the server starts in
 * demo mode and serves the 4 built-in French letters. With a key it switches
 * to live Mistral translation. Nothing is persisted or logged.
 */

const DEFAULT_PORT = 3001;

function loadRootEnv(): void {
  const candidates = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(import.meta.dirname, "../../../.env"),
  ];

  const envPath = candidates.find((candidate) => existsSync(candidate));
  if (envPath === undefined) {
    return;
  }

  try {
    process.loadEnvFile(envPath);
  } catch {
    console.warn(
      "[falc-api] Le fichier .env n'a pas pu être chargé : variables d'environnement ignorées.",
    );
  }
}

function trimmedEnv(name: string): string {
  return (process.env[name] ?? "").trim();
}

function resolvePort(): number {
  const requested = Number(process.env["API_PORT"] || DEFAULT_PORT);

  if (
    Number.isInteger(requested) &&
    requested >= 0 &&
    requested <= 65535
  ) {
    return requested;
  }

  return DEFAULT_PORT;
}

loadRootEnv();

const apiKey = trimmedEnv("MISTRAL_API_KEY");
const mistralModel = trimmedEnv("MISTRAL_MODEL") || undefined;
const ocrModel = trimmedEnv("MISTRAL_OCR_MODEL") || undefined;

const client =
  apiKey.length > 0
    ? createMistralClient(apiKey, { model: mistralModel, ocrModel })
    : undefined;

// In demo mode the demo model name must stay visible, so a configured Mistral
// model is only forwarded when a live client exists.
const app = createApp({
  client,
  model: client === undefined ? undefined : mistralModel,
  ocrModel: client === undefined ? undefined : ocrModel,
});

const port = resolvePort();
const mode = client === undefined ? "demo" : "live";

app.listen(port, "0.0.0.0", () => {
  console.log(
    `[falc-api] API FALC active sur http://0.0.0.0:${port} (mode ${mode}, zeroStorage: true)`,
  );
});
