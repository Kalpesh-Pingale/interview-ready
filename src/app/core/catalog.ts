import { DifficultyId, SkillsetId } from './models';

export interface SkillsetMeta {
  id: SkillsetId;
  label: string;
  initials: string;
  blurb: string;
  /** CoreUI theme colour used for the card accent. */
  color: string;
}

export interface DifficultyMeta {
  id: DifficultyId;
  label: string;
  experience: string;
  blurb: string;
  color: string;
}

/** Phase 1 skillsets, per the Project Brief. */
export const SKILLSETS: readonly SkillsetMeta[] = [
  {
    id: 'functional',
    label: 'Functional Testing',
    initials: 'FT',
    blurb: 'Test design, requirements coverage, defect lifecycle, exploratory testing.',
    color: 'primary',
  },
  {
    id: 'automation',
    label: 'Test Automation',
    initials: 'TA',
    blurb: 'Playwright, Selenium, Cypress, framework design, flakiness, CI execution.',
    color: 'info',
  },
  {
    id: 'performance',
    label: 'Performance Testing',
    initials: 'PT',
    blurb: 'Load models, JMeter/k6/Gatling, percentiles, bottleneck analysis.',
    color: 'warning',
  },
  {
    id: 'security',
    label: 'Security Testing',
    initials: 'ST',
    blurb: 'OWASP Top 10, authn/authz flaws, SAST/DAST, secure SDLC.',
    color: 'danger',
  },
  {
    id: 'sdet',
    label: 'SDET',
    initials: 'SD',
    blurb: 'Coding, data structures, test architecture, CI/CD, tooling ownership.',
    color: 'success',
  },
  {
    id: 'api',
    label: 'API Testing',
    initials: 'AP',
    blurb: 'REST/GraphQL, contracts, status codes, auth, mocking, Postman/RestAssured.',
    color: 'secondary',
  },
  {
    id: 'genai',
    label: 'GenAI & LLM Testing',
    initials: 'AI',
    blurb: 'Testing LLM features, evals, hallucination, RAG, prompt injection, AI-assisted QA.',
    color: 'dark',
  },
];

export const DIFFICULTIES: readonly DifficultyMeta[] = [
  {
    id: 'beginner',
    label: 'Beginner',
    experience: '0–2 years',
    blurb: 'Fundamentals, definitions and basic tool usage.',
    color: 'success',
  },
  {
    id: 'intermediate',
    label: 'Intermediate',
    experience: '2–5 years',
    blurb: 'Applied knowledge, trade-offs, debugging, framework design.',
    color: 'warning',
  },
  {
    id: 'expert',
    label: 'Expert',
    experience: '5+ years',
    blurb: 'Architecture, strategy, edge cases and tool internals.',
    color: 'danger',
  },
];

const SKILLSET_BY_ID = new Map(SKILLSETS.map((s) => [s.id, s]));
const DIFFICULTY_BY_ID = new Map(DIFFICULTIES.map((d) => [d.id, d]));

export function skillsetMeta(id: SkillsetId | string | null | undefined): SkillsetMeta | undefined {
  return id ? SKILLSET_BY_ID.get(id as SkillsetId) : undefined;
}

export function difficultyMeta(
  id: DifficultyId | string | null | undefined,
): DifficultyMeta | undefined {
  return id ? DIFFICULTY_BY_ID.get(id as DifficultyId) : undefined;
}

export function skillsetLabel(id: SkillsetId | string | null | undefined): string {
  return skillsetMeta(id)?.label ?? String(id ?? '');
}

export function difficultyLabel(id: DifficultyId | string | null | undefined): string {
  return difficultyMeta(id)?.label ?? String(id ?? '');
}

/** Quiz shape from the brief: 30 questions, 30 minutes. */
export const QUIZ_QUESTION_COUNT = 30;
export const QUIZ_DURATION_SECONDS = 30 * 60;
