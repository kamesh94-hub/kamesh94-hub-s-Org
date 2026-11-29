import crypto from 'crypto';
import { GoogleGenAI, Schema } from '@google/genai';

export const GEMINI_MODEL = 'gemini-4-hydrogen';

export class AIServiceError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly retryable: boolean;

  constructor(code: string, statusCode: number, message: string, retryable = false) {
    super(message);
    this.name = 'AIServiceError';
    this.code = code;
    this.statusCode = statusCode;
    this.retryable = retryable;
  }
}

interface CacheEntry {
  expiresAt: number;
  value: unknown;
}

const DEFAULT_CACHE_TTL_MS = 45 * 1000;
const responseCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<unknown>>();

export function isGeminiConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY;
  return Boolean(apiKey && apiKey.trim() !== '' && apiKey !== 'MY_GEMINI_API_KEY');
}

export function getGeminiClientOrThrow(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '' || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AIServiceError(
      'GEMINI_API_KEY_MISSING',
      503,
      'Gemini API key is not configured on the server. Set GEMINI_API_KEY in AI Studio Secrets to enable AI generation.',
      false
    );
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientError(err: any): boolean {
  const status = err?.status || err?.statusCode || err?.code;
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const msg = String(err?.message || '').toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('rate limit') ||
    msg.includes('resource_exhausted') ||
    msg.includes('unavailable') ||
    msg.includes('timeout') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('503') ||
    msg.includes('500')
  );
}

/**
 * Executes an async Gemini operation with exponential backoff retries on transient errors.
 */
export async function executeWithRetry<T>(
  operation: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 600
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (err: any) {
      lastError = err;
      if (err instanceof AIServiceError && !err.retryable) {
        throw err;
      }
      if (!isTransientError(err) || attempt === maxAttempts) {
        break;
      }
      const jitter = Math.floor(Math.random() * 200);
      const delay = baseDelayMs * Math.pow(2, attempt - 1) + jitter;
      await sleep(delay);
    }
  }

  if (lastError instanceof AIServiceError) {
    throw lastError;
  }

  const msg = lastError instanceof Error ? lastError.message : 'Gemini request failed';
  const status = (lastError as any)?.status || (lastError as any)?.statusCode || 502;
  throw new AIServiceError(
    status === 429 ? 'GEMINI_RATE_LIMITED' : 'GEMINI_API_ERROR',
    status >= 400 && status < 600 ? status : 502,
    `Gemini AI service error: ${msg}`,
    false
  );
}

function hashCacheKey(namespace: string, payload: unknown): string {
  const raw = JSON.stringify({ namespace, payload, model: GEMINI_MODEL });
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export interface StructuredGenOptions<T> {
  namespace: string;
  systemInstruction: string;
  prompt: string;
  responseSchema: Schema;
  validate: (parsed: any) => T;
  cachePayload?: unknown;
  bypassCache?: boolean;
  cacheTtlMs?: number;
}

/**
 * Reusable structured JSON generator with:
 * - Request deduplication (concurrent identical calls share one upstream promise)
 * - Short TTL caching (prevents duplicate accidental re-fires)
 * - Exponential backoff retry
 * - Gemini responseSchema + programmatic runtime validation
 */
export async function generateStructuredJson<T>(options: StructuredGenOptions<T>): Promise<T> {
  const ai = getGeminiClientOrThrow();
  const key = hashCacheKey(options.namespace, options.cachePayload ?? options.prompt);

  if (!options.bypassCache) {
    const cached = responseCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value as T;
    }

    const inFlight = inFlightRequests.get(key);
    if (inFlight) {
      return (await inFlight) as T;
    }
  }

  const runPromise = (async () => {
    const response = await executeWithRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: options.prompt,
        config: {
          systemInstruction: options.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: options.responseSchema,
        },
      })
    );

    const rawText = (response.text || '').trim();
    if (!rawText) {
      throw new AIServiceError('EMPTY_AI_RESPONSE', 502, 'Gemini returned an empty response payload.');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new AIServiceError(
        'INVALID_AI_JSON',
        502,
        'Gemini returned malformed JSON that failed schema parsing.'
      );
    }

    const validated = options.validate(parsed);

    const ttl = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
    if (ttl > 0) {
      responseCache.set(key, {
        value: validated,
        expiresAt: Date.now() + ttl,
      });
      // Bound cache size
      if (responseCache.size > 120) {
        const oldestKey = responseCache.keys().next().value;
        if (oldestKey) responseCache.delete(oldestKey);
      }
    }

    return validated;
  })();

  if (!options.bypassCache) {
    inFlightRequests.set(key, runPromise);
  }

  try {
    return await runPromise;
  } finally {
    if (!options.bypassCache) {
      inFlightRequests.delete(key);
    }
  }
}

/**
 * Generates grounded conversational text (used by the Context-Aware Campus Chatbot).
 */
export async function generateGroundedText(options: {
  systemInstruction: string;
  prompt: string;
}): Promise<string> {
  const ai = getGeminiClientOrThrow();

  const response = await executeWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: options.prompt,
      config: {
        systemInstruction: options.systemInstruction,
      },
    })
  );

  const text = (response.text || '').trim();
  if (!text) {
    throw new AIServiceError('EMPTY_AI_RESPONSE', 502, 'Gemini returned an empty reply.');
  }
  return text;
}
