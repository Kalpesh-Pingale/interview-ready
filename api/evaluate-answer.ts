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

/** Prompt C from the Project Brief — Mock Interview Evaluator. */
const SYSTEM_PROMPT = `You are a seasoned QA Hiring Manager conducting a mock interview. Evaluate the candidate's answer honestly and constructively.

Be specific and fair. Reward correct reasoning even when the wording is imperfect. Do not inflate scores: a vague or generic answer should score low even if it is confidently written. If the answer is empty or irrelevant, say so plainly.

Return ONLY valid JSON in exactly this shape:
{
  "score": <integer 1-10>,
  "strengths": ["..."],
  "gaps": ["..."],
  "improvement_tip": "<one actionable tip>",
  "model_answer_outline": ["..."],
  "follow_up_question": "<a natural follow-up an interviewer would ask, or null>"
}`;

interface EvaluationResponse {
  score: number;
  strengths: string[];
  gaps: string[];
  improvement_tip: string;
  model_answer_outline: string[];
  follow_up_question: string | null;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  applyCommonHeaders(res);
  if (methodNotAllowed(req, res)) return;

  const question = readText(req.body, 'question', res);
  if (question === null) return;

  const answer = readText(req.body, 'answer', res);
  if (answer === null) return;

  const skillset = readText(req.body, 'skillset', res, { required: false, maxLength: 60 });
  if (skillset === null) return;

  const role = readText(req.body, 'role', res, { required: false, maxLength: 80 });
  if (role === null) return;

  // Content only — never a name, an email or any identifier. See the brief.
  const userPrompt = [
    `Role: ${role || 'QA Engineer'}.`,
    `Skillset: ${skillset || 'General QA'}.`,
    `Question: "${question}".`,
    `Candidate's answer: "${answer}".`,
    'Evaluate.',
  ].join('\n');

  try {
    const { data, provider } = await completeJson<Partial<EvaluationResponse>>({
      system: SYSTEM_PROMPT,
      user: userPrompt,
      // Low temperature: evaluations should be consistent, not creative.
      temperature: 0.2,
      maxTokens: 900,
    });

    const followUp =
      typeof data.follow_up_question === 'string' && data.follow_up_question.trim() !== ''
        ? data.follow_up_question.trim()
        : null;

    // Normalise before returning: the model can return out-of-range scores,
    // missing keys or the string "null", and the UI should never have to cope.
    const evaluation: EvaluationResponse = {
      score: clampScore(data.score, 1, 10),
      strengths: toStringArray(data.strengths),
      gaps: toStringArray(data.gaps),
      improvement_tip:
        typeof data.improvement_tip === 'string' ? data.improvement_tip.trim() : '',
      model_answer_outline: toStringArray(data.model_answer_outline),
      follow_up_question: followUp === 'null' ? null : followUp,
    };

    res.status(200).json({ evaluation, provider });
  } catch (error) {
    if (error instanceof NoProviderAvailableError) {
      providersExhausted(res, error.attempts);
      return;
    }
    console.error('evaluate-answer failed:', error);
    res.status(500).json({ error: 'Something went wrong evaluating that answer.' });
  }
}
