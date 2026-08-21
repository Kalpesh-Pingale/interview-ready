import type { VercelRequest, VercelResponse } from '@vercel/node';

/** Longest field we will forward to a model, in characters. */
export const MAX_FIELD_LENGTH = 6000;

/**
 * Shared request handling for the evaluator endpoints.
 *
 * These are public, unauthenticated endpoints in front of a rate-limited free
 * LLM tier, so input is capped before anything is forwarded — an oversized body
 * is both a cost problem and a way to burn the daily quota for every user.
 */
export function applyCommonHeaders(res: VercelResponse): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  // Evaluations are personal to the request and must never be cached publicly.
  res.setHeader('Cache-Control', 'no-store');
}

export function methodNotAllowed(req: VercelRequest, res: VercelResponse): boolean {
  if (req.method === 'POST') return false;
  res.setHeader('Allow', 'POST');
  res.status(405).json({ error: 'Use POST.' });
  return true;
}

/**
 * Reads a required text field, rejecting anything empty or oversized.
 * Returns null and writes the error response when invalid.
 */
export function readText(
  body: unknown,
  field: string,
  res: VercelResponse,
  { required = true, maxLength = MAX_FIELD_LENGTH } = {},
): string | null {
  const value = (body as Record<string, unknown> | null)?.[field];

  if (value === undefined || value === null || value === '') {
    if (!required) return '';
    res.status(400).json({ error: `"${field}" is required.` });
    return null;
  }

  if (typeof value !== 'string') {
    res.status(400).json({ error: `"${field}" must be text.` });
    return null;
  }

  const trimmed = value.trim();
  if (required && trimmed === '') {
    res.status(400).json({ error: `"${field}" is required.` });
    return null;
  }

  if (trimmed.length > maxLength) {
    res.status(413).json({ error: `"${field}" is too long (max ${maxLength} characters).` });
    return null;
  }

  return trimmed;
}

/** Uniform failure response when the whole provider chain is exhausted. */
export function providersExhausted(res: VercelResponse, attempts: string[]): void {
  // Attempt details name providers and can carry upstream error text, so they
  // are logged for the operator rather than returned to the browser.
  console.error('All LLM providers failed:', attempts);
  res.status(503).json({
    error:
      'The evaluation service is busy right now. Free capacity is shared, so please try again in a minute.',
  });
}
