import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  NoProviderAvailableError,
  clampScore,
  completeJson,
  toStringArray,
} from './_lib/llm.js';
import {
  applyCommonHeaders,
  methodNotAllowed,
  providersExhausted,
  readText,
} from './_lib/http.js';

/** Prompt D from the Project Brief — Scenario-Based Evaluator. */
const SYSTEM_PROMPT = `You are a QA Lead evaluating how a candidate reasons through real-world testing scenarios. There is rarely one right answer; assess reasoning, prioritisation, and trade-off awareness rather than whether they matched a particular solution.

Credit candidates who ask clarifying questions, consider risk and impact, and acknowledge trade-offs. Mark down answers that jump to a tool or a fix without reasoning about the problem. If the response is empty or irrelevant, say so plainly.

Return ONLY valid JSON in exactly this shape:
{
  "reasoning_score": <integer 1-10>,
  "what_worked": ["..."],
  "blind_spots": ["..."],
  "expert_approach": ["<ordered steps an experienced QA lead would take>"],
  "key_takeaway": "<single lesson>"
}`;

interface ScenarioEvaluation {
  reasoning_score: number;
  what_worked: string[];
  blind_spots: string[];
  expert_approach: string[];
  key_takeaway: string;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  applyCommonHeaders(res);
  if (methodNotAllowed(req, res)) return;

  const scenario = readText(req.body, 'scenario', res);
  if (scenario === null) return;

  const response = readText(req.body, 'response', res);
  if (response === null) return;

  // Content only — never a name, an email or any identifier. See the brief.
  const userPrompt = [
    `Scenario: "${scenario}".`,
    `Candidate's response: "${response}".`,
    'Evaluate.',
  ].join('\n');

  try {
    const { data, provider } = await completeJson<Partial<ScenarioEvaluation>>({
      system: SYSTEM_PROMPT,
      user: userPrompt,
      temperature: 0.2,
      maxTokens: 900,
    });

    const evaluation: ScenarioEvaluation = {
      reasoning_score: clampScore(data.reasoning_score, 1, 10),
      what_worked: toStringArray(data.what_worked),
      blind_spots: toStringArray(data.blind_spots),
      expert_approach: toStringArray(data.expert_approach, 10),
      key_takeaway: typeof data.key_takeaway === 'string' ? data.key_takeaway.trim() : '',
    };

    res.status(200).json({ evaluation, provider });
  } catch (error) {
    if (error instanceof NoProviderAvailableError) {
      providersExhausted(res, error.attempts);
      return;
    }
    console.error('evaluate-scenario failed:', error);
    res.status(500).json({ error: 'Something went wrong evaluating that response.' });
  }
}
