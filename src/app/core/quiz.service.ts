import { Injectable, computed, inject, signal } from '@angular/core';
import { QUIZ_DURATION_SECONDS, QUIZ_QUESTION_COUNT } from './catalog';
import {
  Attempt,
  AttemptScore,
  DifficultyId,
  OptionKey,
  SkillsetId,
  SubmitReason,
} from './models';
import { QuestionPoolService } from './question-pool.service';
import { StorageService } from './storage.service';

export type StartResult =
  | { ok: true }
  | { ok: false; reason: 'empty-pool' | 'load-failed' };

/**
 * Owns the attempt that is currently being taken: the questions, the answers,
 * and the countdown. Persists to localStorage on every change so a refresh
 * mid-quiz does not lose 25 minutes of work.
 */
@Injectable({ providedIn: 'root' })
export class QuizService {
  private readonly pool = inject(QuestionPoolService);
  private readonly storage = inject(StorageService);

  private readonly attemptSignal = signal<Attempt | null>(null);
  private readonly nowSignal = signal(Date.now());
  private ticker: ReturnType<typeof setInterval> | null = null;

  /** The attempt in progress, or null when no quiz is running. */
  readonly attempt = this.attemptSignal.asReadonly();

  /** Index of the question on screen. */
  readonly currentIndex = signal(0);

  /**
   * Set when an attempt finishes, so the quiz screen can route to the results.
   * Covers manual submits and the auto-submit at 00:00 identically.
   */
  readonly completedAttemptId = signal<string | null>(null);

  readonly currentQuestion = computed(() => {
    const attempt = this.attemptSignal();
    return attempt ? (attempt.questions[this.currentIndex()] ?? null) : null;
  });

  readonly totalQuestions = computed(() => this.attemptSignal()?.questions.length ?? 0);

  readonly answeredCount = computed(() => {
    const attempt = this.attemptSignal();
    return attempt ? Object.keys(attempt.answers).length : 0;
  });

  readonly remainingSeconds = computed(() => {
    const attempt = this.attemptSignal();
    if (!attempt) return 0;
    return Math.max(0, Math.round((attempt.deadlineAt - this.nowSignal()) / 1000));
  });

  /** mm:ss for the countdown display. */
  readonly remainingLabel = computed(() => formatDuration(this.remainingSeconds()));

  /** Under five minutes left — the UI turns the clock red. */
  readonly isTimeCritical = computed(() => this.remainingSeconds() <= 300);

  /**
   * Restores an attempt left behind by a refresh or closed tab.
   * If its deadline already passed while the app was closed, it is submitted
   * rather than silently thrown away.
   */
  restoreActiveAttempt(): Attempt | null {
    if (this.attemptSignal()) return this.attemptSignal();

    const saved = this.storage.getActiveAttempt();
    if (!saved) return null;

    this.attemptSignal.set(saved);
    this.currentIndex.set(0);
    this.completedAttemptId.set(null);

    if (Date.now() >= saved.deadlineAt) {
      this.submit('timeout');
      return null;
    }

    this.startTicker();
    return saved;
  }

  /** Builds a fresh attempt and starts the clock. */
  async start(skillset: SkillsetId, difficulty: DifficultyId): Promise<StartResult> {
    const questions = await this.pool.buildQuiz(
      skillset,
      difficulty,
      QUIZ_QUESTION_COUNT,
      this.storage.getSeenIds(),
    );
    if (!questions.length) {
      return { ok: false, reason: this.pool.loadError() ? 'load-failed' : 'empty-pool' };
    }

    const startedAt = Date.now();
    const attempt: Attempt = {
      id: newAttemptId(),
      skillset,
      difficulty,
      durationSeconds: QUIZ_DURATION_SECONDS,
      startedAt,
      deadlineAt: startedAt + QUIZ_DURATION_SECONDS * 1000,
      finishedAt: null,
      submitReason: null,
      questions,
      answers: {},
      flagged: [],
    };

    // Mark as seen at the start, not at submit: a user who abandons a quiz
    // should still get different questions next time.
    this.storage.markSeen(questions.map((q) => q.id));

    this.completedAttemptId.set(null);
    this.currentIndex.set(0);
    this.attemptSignal.set(attempt);
    this.persist();
    this.startTicker();

    return { ok: true };
  }

  selectAnswer(questionId: string, key: OptionKey): void {
    this.updateAttempt((attempt) => ({
      ...attempt,
      answers: { ...attempt.answers, [questionId]: key },
    }));
  }

  clearAnswer(questionId: string): void {
    this.updateAttempt((attempt) => {
      const answers = { ...attempt.answers };
      delete answers[questionId];
      return { ...attempt, answers };
    });
  }

  toggleFlag(questionId: string): void {
    this.updateAttempt((attempt) => ({
      ...attempt,
      flagged: attempt.flagged.includes(questionId)
        ? attempt.flagged.filter((id) => id !== questionId)
        : [...attempt.flagged, questionId],
    }));
  }

  goTo(index: number): void {
    const total = this.totalQuestions();
    if (index >= 0 && index < total) this.currentIndex.set(index);
  }

  next(): void {
    this.goTo(this.currentIndex() + 1);
  }

  previous(): void {
    this.goTo(this.currentIndex() - 1);
  }

  /** Finishes the attempt, stores it, and signals the results route. */
  submit(reason: SubmitReason = 'manual'): void {
    const attempt = this.attemptSignal();
    if (!attempt) return;

    const completed: Attempt = {
      ...attempt,
      finishedAt: Date.now(),
      submitReason: reason,
    };

    this.stopTicker();
    this.storage.saveCompletedAttempt(completed);
    this.storage.clearActiveAttempt();
    this.attemptSignal.set(null);
    this.completedAttemptId.set(completed.id);
  }

  /** Abandons the attempt without recording a result. */
  abandon(): void {
    this.stopTicker();
    this.storage.clearActiveAttempt();
    this.attemptSignal.set(null);
    this.completedAttemptId.set(null);
  }

  // --- internals -----------------------------------------------------------

  private updateAttempt(change: (attempt: Attempt) => Attempt): void {
    const attempt = this.attemptSignal();
    if (!attempt) return;
    this.attemptSignal.set(change(attempt));
    this.persist();
  }

  private persist(): void {
    const attempt = this.attemptSignal();
    if (attempt) this.storage.saveActiveAttempt(attempt);
  }

  private startTicker(): void {
    this.stopTicker();
    this.nowSignal.set(Date.now());
    // The deadline is an absolute timestamp, so a throttled background tab
    // cannot buy the user extra time — we only re-read the wall clock here.
    this.ticker = setInterval(() => {
      this.nowSignal.set(Date.now());
      if (this.attemptSignal() && this.remainingSeconds() <= 0) {
        this.submit('timeout');
      }
    }, 500);
  }

  private stopTicker(): void {
    if (this.ticker !== null) {
      clearInterval(this.ticker);
      this.ticker = null;
    }
  }
}

/** Grades a finished attempt. Unanswered questions count as wrong but are shown separately. */
export function scoreAttempt(attempt: Attempt): AttemptScore {
  let correct = 0;
  let unanswered = 0;

  for (const question of attempt.questions) {
    const given = attempt.answers[question.id];
    if (!given) unanswered++;
    else if (given === question.correctKey) correct++;
  }

  const total = attempt.questions.length;
  return {
    correct,
    wrong: total - correct - unanswered,
    unanswered,
    total,
    percent: total ? Math.round((correct / total) * 100) : 0,
    timeUsedSeconds: Math.max(
      0,
      Math.round(((attempt.finishedAt ?? attempt.startedAt) - attempt.startedAt) / 1000),
    ),
  };
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function newAttemptId(): string {
  const random =
    globalThis.crypto?.randomUUID?.().slice(0, 8) ?? Math.random().toString(36).slice(2, 10);
  return `a-${Date.now().toString(36)}-${random}`;
}
