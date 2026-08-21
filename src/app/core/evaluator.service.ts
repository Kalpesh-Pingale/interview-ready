import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SkillsetId } from './models';

const PRACTICE_URL = 'data/practice.json';

export interface InterviewQuestion {
  id: string;
  skillset: SkillsetId;
  question: string;
}

export interface PracticeScenario {
  id: string;
  title: string;
  skillset: SkillsetId;
  scenario: string;
}

export interface PracticeContent {
  roles: string[];
  interview_questions: InterviewQuestion[];
  scenarios: PracticeScenario[];
}

/** Shape returned by POST /api/evaluate-answer. */
export interface AnswerEvaluation {
  score: number;
  strengths: string[];
  gaps: string[];
  improvement_tip: string;
  model_answer_outline: string[];
  follow_up_question: string | null;
}

/** Shape returned by POST /api/evaluate-scenario. */
export interface ScenarioEvaluation {
  reasoning_score: number;
  what_worked: string[];
  blind_spots: string[];
  expert_approach: string[];
  key_takeaway: string;
}

export type EvaluationResult<T> =
  | { ok: true; evaluation: T }
  | { ok: false; message: string };

/**
 * Client for the Phase 2 evaluators.
 *
 * The LLM call itself happens in a Vercel serverless function under /api, so
 * the provider API keys stay server-side. This class never sees a key, and it
 * sends content only — no names, no emails, no identifiers.
 */
@Injectable({ providedIn: 'root' })
export class EvaluatorService {
  private readonly http = inject(HttpClient);

  private practiceLoading: Promise<PracticeContent | null> | null = null;

  readonly contentError = signal<string | null>(null);

  async loadPractice(): Promise<PracticeContent | null> {
    this.practiceLoading ??= this.fetchPractice();
    return this.practiceLoading;
  }

  async evaluateAnswer(input: {
    question: string;
    answer: string;
    skillset?: string;
    role?: string;
  }): Promise<EvaluationResult<AnswerEvaluation>> {
    return this.post<AnswerEvaluation>('/api/evaluate-answer', input);
  }

  async evaluateScenario(input: {
    scenario: string;
    response: string;
  }): Promise<EvaluationResult<ScenarioEvaluation>> {
    return this.post<ScenarioEvaluation>('/api/evaluate-scenario', input);
  }

  private async post<T>(
    url: string,
    body: Record<string, string | undefined>,
  ): Promise<EvaluationResult<T>> {
    try {
      const result = await firstValueFrom(
        this.http.post<{ evaluation: T }>(url, body),
      );
      return { ok: true, evaluation: result.evaluation };
    } catch (error) {
      return { ok: false, message: describeError(error) };
    }
  }

  private async fetchPractice(): Promise<PracticeContent | null> {
    try {
      const content = await firstValueFrom(this.http.get<PracticeContent>(PRACTICE_URL));
      this.contentError.set(null);
      return content;
    } catch {
      this.contentError.set('Could not load the practice questions. Please refresh the page.');
      this.practiceLoading = null;
      return null;
    }
  }
}

function describeError(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'Something went wrong. Please try again.';
  }

  // The serverless function returns a friendly message in `error` where it can.
  const serverMessage =
    typeof error.error?.error === 'string' ? (error.error.error as string) : null;

  switch (error.status) {
    case 0:
      return 'Could not reach the evaluator. Check your connection and try again.';
    case 404:
      return 'The evaluator is not running. It needs the serverless functions — see "Running the evaluators" in the README.';
    case 413:
      return serverMessage ?? 'That answer is too long. Please shorten it and try again.';
    case 429:
    case 503:
      return (
        serverMessage ??
        'The evaluator is busy. Free capacity is shared, so please try again in a minute.'
      );
    default:
      return serverMessage ?? 'The evaluator could not score that. Please try again.';
  }
}
