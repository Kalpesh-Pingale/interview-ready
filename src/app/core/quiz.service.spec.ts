import { Attempt, OptionKey, QuizQuestion } from './models';
import { formatDuration, scoreAttempt } from './quiz.service';

function question(id: string, correctKey: OptionKey): QuizQuestion {
  return {
    id,
    skillset: 'functional',
    difficulty: 'beginner',
    subTopic: 'Test design',
    question: `Question ${id}?`,
    options: (['A', 'B', 'C', 'D'] as OptionKey[]).map((key) => ({ key, text: `Option ${key}` })),
    correctKey,
    explanation: 'Because.',
  };
}

function attempt(
  questions: QuizQuestion[],
  answers: Record<string, OptionKey>,
  elapsedSeconds = 0,
): Attempt {
  const startedAt = 1_700_000_000_000;
  return {
    id: 'a-test',
    skillset: 'functional',
    difficulty: 'beginner',
    durationSeconds: 1800,
    startedAt,
    deadlineAt: startedAt + 1_800_000,
    finishedAt: startedAt + elapsedSeconds * 1000,
    submitReason: 'manual',
    questions,
    answers,
    flagged: [],
  };
}

describe('scoreAttempt', () => {
  it('counts correct, wrong and unanswered separately', () => {
    const questions = [question('q1', 'A'), question('q2', 'B'), question('q3', 'C')];
    const score = scoreAttempt(attempt(questions, { q1: 'A', q2: 'D' }));

    expect(score.correct).toBe(1);
    expect(score.wrong).toBe(1);
    expect(score.unanswered).toBe(1);
    expect(score.total).toBe(3);
  });

  it('treats unanswered questions as not correct when computing the percentage', () => {
    const questions = [question('q1', 'A'), question('q2', 'B')];
    const score = scoreAttempt(attempt(questions, { q1: 'A' }));

    expect(score.percent).toBe(50);
  });

  it('reports 100% only when every question is answered correctly', () => {
    const questions = [question('q1', 'A'), question('q2', 'B')];
    const score = scoreAttempt(attempt(questions, { q1: 'A', q2: 'B' }));

    expect(score.percent).toBe(100);
    expect(score.wrong).toBe(0);
    expect(score.unanswered).toBe(0);
  });

  it('derives time used from the start and finish timestamps', () => {
    const score = scoreAttempt(attempt([question('q1', 'A')], {}, 754));
    expect(score.timeUsedSeconds).toBe(754);
  });
});

describe('formatDuration', () => {
  it('pads minutes and seconds to two digits', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(9)).toBe('00:09');
    expect(formatDuration(1800)).toBe('30:00');
    expect(formatDuration(605)).toBe('10:05');
  });

  it('never renders a negative countdown', () => {
    expect(formatDuration(-30)).toBe('00:00');
  });
});
