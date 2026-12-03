import {
  getSampleById,
  translateToFalc,
  type TranslateInput,
  type TranslateResult,
} from "@falc/core";

/**
 * Zero-storage API client for the FALC mobile app.
 *
 * This module intentionally has no `expo-constants` import: the Expo host URI
 * is injected by the app through `configureApiFromHostUri`, so the pure URL
 * helpers keep running in plain Node under `tsx --test`.
 */

export type ApiMode = "live" | "demo";

export interface ApiHealth {
  ok: boolean;
  mode: ApiMode;
  model: string;
  ocrModel: string;
  zeroStorage: boolean;
}

export interface ApiSample {
  id: string;
  label: string;
  sender: string;
  category: string;
  description: string;
  sourceText?: string;
}

const API_PORT = 3001;
const DEFAULT_API_URL = `http://localhost:${API_PORT}`;
const HEALTH_TIMEOUT_MS = 4_000;
const SAMPLES_TIMEOUT_MS = 8_000;
const TRANSLATE_TIMEOUT_MS = 90_000;

/** Error returned by the FALC backend (as opposed to a transport failure). */
export class FalcApiError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = "FalcApiError";
    this.status = status;
  }
}

interface RequestOptions {
  baseUrl?: string;
  timeoutMs?: number;
}

function trimTrailingSlashes(url: string): string {
  return url.replace(/\/+$/u, "");
}

function extractHost(hostPort: string): string {
  const trimmed = hostPort.trim();

  if (trimmed.startsWith("[")) {
    const closing = trimmed.indexOf("]");
    return closing > 1 ? trimmed.slice(1, closing) : "";
  }

  return trimmed.split(":")[0]?.trim() ?? "";
}

function isLoopbackHost(host: string): boolean {
  const normalized = host.toLowerCase();
  return (
    normalized === "localhost" ||
    normalized === "127.0.0.1" ||
    normalized === "::1" ||
    normalized === "0.0.0.0"
  );
}

function formatHostForUrl(host: string): string {
  // IPv6 literals must stay inside brackets inside an URL authority.
  return host.includes(":") ? `[${host}]` : host;
}

/**
 * Resolves the backend base URL.
 *
 * Priority: explicit `envUrl` (e.g. `EXPO_PUBLIC_API_URL`) > the Expo dev
 * server host (LAN IP, port 3001) > `http://localhost:3001`.
 */
export function resolveApiBaseUrl(
  hostUri?: string | null,
  envUrl?: string,
): string {
  const env = typeof envUrl === "string" ? envUrl.trim() : "";
  if (env.length > 0) {
    return trimTrailingSlashes(env);
  }

  const rawHostUri = typeof hostUri === "string" ? hostUri.trim() : "";
  if (rawHostUri.length > 0) {
    const withoutScheme = rawHostUri.replace(
      /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//u,
      "",
    );
    const authority = withoutScheme.split("/")[0] ?? "";
    const host = extractHost(authority);

    if (host.length > 0 && !isLoopbackHost(host)) {
      return `http://${formatHostForUrl(host)}:${API_PORT}`;
    }
  }

  return DEFAULT_API_URL;
}

function readEnvApiUrl(): string | undefined {
  try {
    return process.env.EXPO_PUBLIC_API_URL;
  } catch {
    return undefined;
  }
}

let configuredBaseUrl: string | null = null;

/** Explicitly pins the API base URL (tests, settings, custom deployments). */
export function setApiBaseUrl(url: string | null): void {
  const trimmed = typeof url === "string" ? url.trim() : "";
  configuredBaseUrl = trimmed.length > 0 ? trimTrailingSlashes(trimmed) : null;
}

/** Returns the effective API base URL, computing it lazily if needed. */
export function getApiBaseUrl(): string {
  if (configuredBaseUrl !== null) {
    return configuredBaseUrl;
  }

  const envUrl = readEnvApiUrl();
  if (typeof envUrl === "string" && envUrl.trim().length > 0) {
    return trimTrailingSlashes(envUrl.trim());
  }

  return DEFAULT_API_URL;
}

/**
 * Called once by `App.tsx` with `Constants.expoConfig?.hostUri` so a physical
 * phone reaches the dev machine's API instead of its own localhost.
 */
export function configureApiFromHostUri(hostUri?: string | null): string {
  const baseUrl = resolveApiBaseUrl(hostUri ?? null, readEnvApiUrl());
  configuredBaseUrl = baseUrl;
  return baseUrl;
}

function resolveRequestBaseUrl(options: RequestOptions): string {
  const explicit = typeof options.baseUrl === "string" ? options.baseUrl.trim() : "";
  return explicit.length > 0 ? trimTrailingSlashes(explicit) : getApiBaseUrl();
}

interface TimeoutController {
  signal: AbortSignal;
  clear: () => void;
}

function createTimeoutController(timeoutMs: number): TimeoutController {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  return {
    signal: controller.signal,
    clear: () => {
      clearTimeout(timer);
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

async function apiErrorFromResponse(response: Response): Promise<FalcApiError> {
  let message = `Le service FALC a répondu avec le code ${response.status}.`;

  try {
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body.error === "string") {
      const trimmed = body.error.trim();
      if (trimmed.length > 0) {
        message = trimmed;
      }
    }
  } catch {
    // Ignore invalid error bodies: the status-based message is enough.
  }

  return new FalcApiError(message, response.status);
}

function toUserFacingError(error: unknown): Error {
  if (error instanceof FalcApiError) {
    return error;
  }

  if (isAbortError(error)) {
    return new Error(
      "Le service FALC met trop de temps à répondre. Vérifiez votre connexion puis réessayez.",
    );
  }

  return new Error(
    "Impossible de joindre le service FALC. Vérifiez que l'API est démarrée (npm run dev:api) puis réessayez.",
  );
}

function isTranslateResult(value: unknown): value is TranslateResult {
  if (!isRecord(value) || !isRecord(value.document)) {
    return false;
  }

  return (
    Array.isArray(value.document.summary) &&
    Array.isArray(value.document.sections) &&
    isRecord(value.finalAudit) &&
    typeof value.finalAudit.score === "number" &&
    isRecord(value.metrics)
  );
}

/** Checks the backend availability and live/demo mode. */
export async function fetchHealth(
  options: RequestOptions = {},
): Promise<ApiHealth> {
  const baseUrl = resolveRequestBaseUrl(options);
  const timeout = createTimeoutController(
    options.timeoutMs ?? HEALTH_TIMEOUT_MS,
  );

  try {
    const response = await fetch(`${baseUrl}/api/health`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: timeout.signal,
    });

    if (!response.ok) {
      throw await apiErrorFromResponse(response);
    }

    const body: unknown = await response.json();
    if (!isRecord(body)) {
      throw new FalcApiError("La réponse de santé du service FALC est invalide.");
    }

    return {
      ok: body.ok === true,
      mode: body.mode === "live" ? "live" : "demo",
      model: typeof body.model === "string" ? body.model : "",
      ocrModel: typeof body.ocrModel === "string" ? body.ocrModel : "",
      zeroStorage: body.zeroStorage === true,
    };
  } catch (error) {
    throw toUserFacingError(error);
  } finally {
    timeout.clear();
  }
}

/** Loads the four demo letters exposed by the backend. */
export async function fetchSamples(
  options: RequestOptions = {},
): Promise<ApiSample[]> {
  const baseUrl = resolveRequestBaseUrl(options);
  const timeout = createTimeoutController(
    options.timeoutMs ?? SAMPLES_TIMEOUT_MS,
  );

  try {
    const response = await fetch(`${baseUrl}/api/samples`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: timeout.signal,
    });

    if (!response.ok) {
      throw await apiErrorFromResponse(response);
    }

    const body: unknown = await response.json();
    if (!isRecord(body) || !Array.isArray(body.samples)) {
      throw new FalcApiError("La liste des exemples FALC est invalide.");
    }

    return body.samples.filter((sample): sample is ApiSample => {
      return (
        isRecord(sample) &&
        typeof sample.id === "string" &&
        typeof sample.label === "string"
      );
    });
  } catch (error) {
    throw toUserFacingError(error);
  } finally {
    timeout.clear();
  }
}

/**
 * Translates a letter through the backend.
 *
 * When the API is unreachable and the request targets one of the four built-in
 * letters, the exact same zero-storage demo pipeline runs locally so the app
 * stays fully usable without `MISTRAL_API_KEY`.
 */
export async function translateLetter(
  input: TranslateInput,
  options: RequestOptions = {},
): Promise<TranslateResult> {
  const baseUrl = resolveRequestBaseUrl(options);
  const timeout = createTimeoutController(
    options.timeoutMs ?? TRANSLATE_TIMEOUT_MS,
  );

  try {
    const response = await fetch(`${baseUrl}/api/translate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(input),
      signal: timeout.signal,
    });

    if (!response.ok) {
      throw await apiErrorFromResponse(response);
    }

    const body: unknown = await response.json();
    if (!isTranslateResult(body)) {
      throw new FalcApiError(
        "La réponse du service FALC est incomplète. Veuillez réessayer.",
      );
    }

    return body;
  } catch (error) {
    if (canFallbackToLocalDemo(error, input)) {
      return translateToFalc(
        {
          sampleId: input.sampleId,
          piiProtection: input.piiProtection,
        },
        { mode: "demo" },
      );
    }

    throw toUserFacingError(error);
  } finally {
    timeout.clear();
  }
}

function canFallbackToLocalDemo(
  error: unknown,
  input: TranslateInput,
): boolean {
  // Only a transport failure (not an HTTP error from a reachable backend)
  // justifies the offline demo fallback.
  if (error instanceof FalcApiError) {
    return false;
  }

  if (typeof input.sampleId !== "string" || input.sampleId.trim().length === 0) {
    return false;
  }

  return getSampleById(input.sampleId.trim()) !== undefined;
}
