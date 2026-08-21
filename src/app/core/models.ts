/**
 * Shared domain types for the Interview Ready app.
 *
 * `PoolQuestion` mirrors exactly what the LLM batch generator writes into
 * `public/data/question-pool.json` (see "Prompt A" in the Project Brief), so the
 * generation workflow added later can append to the pool without touching the app.
 */

export type SkillsetId =
  | 'functional'
  | 'automation'
  | 'performance'
  | 'security'
  | 'sdet'
  | 'api'
  | 'genai';

export type DifficultyId = 'beginner' | 'intermediate' | 'expert';

export type OptionKey = 'A' | 'B' | 'C' | 'D';

/**
 * Human-in-the-loop flag from the brief: freshly generated questions land as
 * `pending_review` and are invisible to users until a QA expert approves them.
 */
export type ReviewStatus = 'approved' | 'pending_review';

/** One question exactly as stored in the JSON pool. */
export interface PoolQuestion {
  id: string;
  skillset: SkillsetId;
  difficulty: DifficultyId;
  sub_topic: string;
  question: string;
  options: Record<OptionKey, string>;
  correct_answer: OptionKey;
  explanation: string;
  status?: ReviewStatus;
  added_at?: string;
}

/** One skillset's question file (`public/data/questions/<skillset>.json`). */
export interface QuestionPool {
  version: number;
  generated_at: string;
  skillset?: SkillsetId;
  questions: PoolQuestion[];
}

/**
 * `public/data/questions/index.json` — how many approved questions exist per
 * skillset and difficulty.
 *
 * The setup screen needs those counts before the user has picked anything, and
 * downloading every question just to count them would mean ~800 KB on first
 * paint. The index is a couple of kilobytes; the matching skillset file is
 * fetched only once the user actually chooses a skillset.
 */
export interface PoolIndex {
  version: number;
  generated_at: string;
  counts: Partial<Record<SkillsetId, Partial<Record<DifficultyId, number>>>>;
}

/** An answer option after shuffling — `key` still points back at the pool option. */
export interface QuizOption {
  key: OptionKey;
  text: string;
}

/** A question prepared for one specific attempt (options already shuffled). */
export interface QuizQuestion {
  id: string;
  skillset: SkillsetId;
  difficulty: DifficultyId;
  subTopic: string;
  question: string;
  options: QuizOption[];
  correctKey: OptionKey;
  explanation: string;
}

export type SubmitReason = 'manual' | 'timeout';

/** A quiz attempt — in progress or completed. Persisted to localStorage. */
export interface Attempt {
  id: string;
  skillset: SkillsetId;
  difficulty: DifficultyId;
  durationSeconds: number;
  startedAt: number;
  deadlineAt: number;
  finishedAt: number | null;
  submitReason: SubmitReason | null;
  questions: QuizQuestion[];
  /** questionId -> chosen option key. Missing entry means unanswered. */
  answers: Record<string, OptionKey>;
  /** Question ids the user flagged to revisit before submitting. */
  flagged: string[];
}

/** Derived scoreboard for a completed attempt. */
export interface AttemptScore {
  correct: number;
  wrong: number;
  unanswered: number;
  total: number;
  percent: number;
  timeUsedSeconds: number;
}

/** Output of "Prompt B — Study Guideline Generator". */
export interface StudyGuide {
  skillset: SkillsetId;
  market_summary: string;
  must_know_tools: string[];
  core_concepts: string[];
  study_roadmap: { phase: string; focus: string; resources_type: string }[];
  common_interview_topics: string[];
  red_flags_to_avoid: string[];
}
