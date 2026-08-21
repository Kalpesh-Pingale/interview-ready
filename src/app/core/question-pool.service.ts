import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  DifficultyId,
  OptionKey,
  PoolIndex,
  PoolQuestion,
  QuestionPool,
  QuizQuestion,
  SkillsetId,
} from './models';

const INDEX_URL = 'data/questions/index.json';
const skillsetUrl = (skillset: SkillsetId) => `data/questions/${skillset}.json`;

const OPTION_KEYS: readonly OptionKey[] = ['A', 'B', 'C', 'D'];

/**
 * Loads and serves the rotating question pool.
 *
 * The pool is split one file per skillset, with a small index holding the
 * counts. The setup screen only needs the index; a skillset's questions are
 * fetched the moment the user selects it, so nobody downloads 600+ questions to
 * take a 30-question quiz.
 *
 * The daily batch-generation job described in the brief appends to a single
 * skillset file and bumps its number in the index — nothing here changes.
 */
@Injectable({ providedIn: 'root' })
export class QuestionPoolService {
  private readonly http = inject(HttpClient);

  private indexLoading: Promise<PoolIndex | null> | null = null;
  private index: PoolIndex | null = null;

  private readonly skillsetLoading = new Map<SkillsetId, Promise<PoolQuestion[]>>();
  private readonly skillsetQuestions = new Map<SkillsetId, PoolQuestion[]>();

  /** Bumped whenever new data arrives, so template computeds re-run. */
  readonly revision = signal(0);
  readonly indexLoaded = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly generatedAt = signal<string | null>(null);

  /** Loads the counts index once and caches it for the session. */
  async loadIndex(): Promise<PoolIndex | null> {
    this.indexLoading ??= this.fetchIndex();
    return this.indexLoading;
  }

  /** Loads (and caches) one skillset's questions. */
  async loadSkillset(skillset: SkillsetId): Promise<PoolQuestion[]> {
    const cached = this.skillsetLoading.get(skillset);
    if (cached) return cached;

    const pending = this.fetchSkillset(skillset);
    this.skillsetLoading.set(skillset, pending);
    return pending;
  }

  /** True once this skillset's questions are in memory. */
  isSkillsetLoaded(skillset: SkillsetId): boolean {
    this.revision();
    return this.skillsetQuestions.has(skillset);
  }

  /** Approved questions for a skillset + difficulty, from the index. */
  countFor(skillset: SkillsetId, difficulty: DifficultyId): number {
    this.revision();
    return this.index?.counts?.[skillset]?.[difficulty] ?? 0;
  }

  /**
   * Pool size plus how much of it this user has not been served yet.
   *
   * `unseen` is only meaningful once the skillset file is loaded; until then it
   * comes back null and the caller shows the total alone.
   */
  availabilityFor(
    skillset: SkillsetId,
    difficulty: DifficultyId,
    seenIds: ReadonlySet<string>,
  ): { total: number; unseen: number | null } {
    this.revision();
    const loaded = this.skillsetQuestions.get(skillset);
    if (!loaded) return { total: this.countFor(skillset, difficulty), unseen: null };

    const candidates = loaded.filter((q) => q.difficulty === difficulty);
    return {
      total: candidates.length,
      unseen: candidates.filter((q) => !seenIds.has(q.id)).length,
    };
  }

  /**
   * Picks the questions for one attempt.
   *
   * Questions the user has not seen before come first; only if the pool cannot
   * fill the quiz do we fall back to repeats. That is the "non-repeating per
   * user" behaviour from the brief, and it degrades gracefully while a skillset
   * is still filling up.
   */
  async buildQuiz(
    skillset: SkillsetId,
    difficulty: DifficultyId,
    count: number,
    seenIds: ReadonlySet<string>,
  ): Promise<QuizQuestion[]> {
    const questions = await this.loadSkillset(skillset);
    const candidates = questions.filter((q) => q.difficulty === difficulty);

    const fresh = shuffle(candidates.filter((q) => !seenIds.has(q.id)));
    const repeats = shuffle(candidates.filter((q) => seenIds.has(q.id)));

    return [...fresh, ...repeats].slice(0, count).map(toQuizQuestion);
  }

  private async fetchIndex(): Promise<PoolIndex | null> {
    try {
      const index = await firstValueFrom(this.http.get<PoolIndex>(INDEX_URL));
      this.index = index;
      this.generatedAt.set(index?.generated_at ?? null);
      this.loadError.set(null);
    } catch {
      this.index = null;
      this.loadError.set(
        'Could not load the question pool. Check your connection and refresh the page.',
      );
      // Allow a later attempt to retry instead of caching the failure forever.
      this.indexLoading = null;
    }
    this.indexLoaded.set(true);
    this.revision.update((n) => n + 1);
    return this.index;
  }

  private async fetchSkillset(skillset: SkillsetId): Promise<PoolQuestion[]> {
    let questions: PoolQuestion[] = [];
    try {
      const pool = await firstValueFrom(this.http.get<QuestionPool>(skillsetUrl(skillset)));
      questions = (pool?.questions ?? []).filter(isServable);
      this.skillsetQuestions.set(skillset, questions);
      this.loadError.set(null);
    } catch {
      this.loadError.set(
        `Could not load the ${skillset} questions. Check your connection and try again.`,
      );
      this.skillsetLoading.delete(skillset);
    }
    this.revision.update((n) => n + 1);
    return questions;
  }
}

/**
 * Only fully-formed, human-approved questions reach users. Questions written by
 * the batch generator arrive as `pending_review` and stay hidden until the
 * owner approves them — LLM for volume, human for quality.
 */
function isServable(q: PoolQuestion): boolean {
  return (
    !!q?.id &&
    !!q.question &&
    !!q.options &&
    OPTION_KEYS.every((k) => typeof q.options[k] === 'string' && q.options[k].trim() !== '') &&
    OPTION_KEYS.includes(q.correct_answer) &&
    (q.status ?? 'approved') === 'approved'
  );
}

function toQuizQuestion(q: PoolQuestion): QuizQuestion {
  return {
    id: q.id,
    skillset: q.skillset,
    difficulty: q.difficulty,
    subTopic: q.sub_topic,
    question: q.question,
    // Options are shuffled so the correct answer is not always in the same
    // place, but each option keeps its original key so grading stays simple.
    options: shuffle(OPTION_KEYS.map((key) => ({ key, text: q.options[key] }))),
    correctKey: q.correct_answer,
    explanation: q.explanation,
  };
}

/** Fisher–Yates on a copy; never mutates the cached pool. */
function shuffle<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
