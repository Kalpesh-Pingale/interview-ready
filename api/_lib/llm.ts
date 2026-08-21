/**
 * Server-side LLM access with multi-provider fallback.
 *
 * Two rules from the Project Brief are enforced here and must stay enforced:
 *
 *   1. API keys are read from environment variables on the server only. Nothing
 *      in this file may ever be imported by the Angular app in `src/`.
 *   2. No user personal data goes into a prompt. Callers pass content only —
 *      questions, answers, scenarios — never names, emails or identifiers.
 *
 * Every provider below speaks the OpenAI chat-completions format, including
 * Gemini via its compatibility endpoint. That keeps one code path instead of an
 * adapter per vendor, so adding a provider is one entry in PROVIDERS.
 */

export interface ProviderConfig {
  id: string;
  baseUrl: string;
  model: string;
  apiKeyEnv: string;
}

/**
 * Ordered fallback chain for live evaluator calls: fastest first, because a
 * Vercel Hobby function is killed at roughly 10 seconds.
 *
 * Free tiers delete models with little notice, so this is deliberately a list
 * you can edit rather than a hardcoded model — if one entry dies, the next is
 * tried and the feature keeps working.
 *
 * This is not hypothetical: llama-3.3-70b-versatile was removed by Groq and had
 * to be dropped from this list. To see what a provider currently offers:
 *   curl https://api.groq.com/openai/v1/models -H "Authorization: Bearer $GROQ_API_KEY"
 */
export const PROVIDERS: ProviderConfig[] = [
  {
    id: 'groq-gpt-oss-120b',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'openai/gpt-oss-120b',
    apiKeyEnv: 'GROQ_API_KEY',
  },
  {
    id: 'groq-gpt-oss-20b',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'openai/gpt-oss-20b',
    apiKeyEnv: 'GROQ_API_KEY',
  },
  {
    id: 'cerebras-llama-70b',
    baseUrl: 'https://api.cerebras.ai/v1',
    model: 'llama-3.3-70b',
    apiKeyEnv: 'CEREBRAS_API_KEY',
  },
  {
    id: 'gemini-flash',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.0-flash',
    apiKeyEnv: 'GEMINI_API_KEY',
  },
  {
    id: 'openrouter-llama-70b',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    apiKeyEnv: 'OPENROUTER_API_KEY',
  },
];

export class NoProviderAvailableError extends Error {
  constructor(public readonly attempts: string[]) {
    super('Every configured LLM provider failed or is unavailable.');
    this.name = 'NoProviderAvailableError';
  }
}

interface CompletionOptions {
  system: string;
  user: string;
  temperature: number;
  maxTokens?: number;
  /** Milliseconds allowed per provider attempt. */
  perAttemptTimeoutMs?: number;
}

/**
 * Tries each configured provider in order, moving on when one is rate limited,
 * unavailable, or has had its model deleted. Returns the first usable JSON object.
 */
export async function completeJson<T>(options: CompletionOptions): Promise<{
  data: T;
  provider: string;
}> {
  const {
    system,
    user,
    temperature,
    maxTokens = 900,
    perAttemptTimeoutMs = 8000,
  } = options;

  const attempts: string[] = [];

  for (const provider of PROVIDERS) {
    const apiKey = process.env[provider.apiKeyEnv];
    if (!apiKey) {
      attempts.push(`${provider.id}: no ${provider.apiKeyEnv} configured`);
      continue;
    }

    try {
      const text = await callProvider(provider, apiKey, {
        system,
        user,
        temperature,
        maxTokens,
        perAttemptTimeoutMs,
      });
      const data = parseJsonLoosely<T>(text);
      if (data === null) {
        attempts.push(`${provider.id}: response was not valid JSON`);
        continue;
      }
      return { data, provider: provider.id };
    } catch (error) {
      attempts.push(`${provider.id}: ${(error as Error).message}`);
      // Fall through to the next provider — that is the whole point of the chain.
    }
  }

  throw new NoProviderAvailableError(attempts);
}

async function callProvider(
  provider: ProviderConfig,
  apiKey: string,
  options: Required<Omit<CompletionOptions, never>>,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.perAttemptTimeoutMs);

  try {
    const response = await fetch(`${provider.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: provider.model,
        temperature: options.temperature,
        max_tokens: options.maxTokens,
        // Ask for JSON natively where supported; parseJsonLoosely covers the rest.
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: options.system },
          { role: 'user', content: options.user },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`HTTP ${response.status} ${detail.slice(0, 200)}`);
    }

    const body = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = body?.choices?.[0]?.message?.content;
    if (!content) throw new Error('empty completion');
    return content;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Models wrap JSON in prose or markdown fences even when told not to, so parse
 * defensively: try as-is, then strip fences, then fall back to the outermost
 * brace pair.
 */
export function parseJsonLoosely<T>(raw: string): T | null {
  const attempts = [
    raw,
    raw.replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, ''),
    raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1),
  ];

  for (const candidate of attempts) {
    const trimmed = candidate?.trim();
    if (!trimmed) continue;
    try {
      return JSON.parse(trimmed) as T;
    } catch {
      // Try the next strategy.
    }
  }
  return null;
}

/** Clamps a value into a range, for scores an LLM may return out of bounds. */
export function clampScore(value: unknown, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Coerces a value into a string array, dropping anything unusable. */
export function toStringArray(value: unknown, limit = 8): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim() !== '')
    .map((item) => item.trim())
    .slice(0, limit);
}
