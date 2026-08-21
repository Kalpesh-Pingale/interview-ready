import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  BadgeComponent,
  ButtonDirective,
  CardBodyComponent,
  CardComponent,
  CardHeaderComponent,
  ColComponent,
  ProgressBarComponent,
  ProgressComponent,
  RowComponent,
} from '@coreui/angular';
import { difficultyLabel, skillsetLabel } from '../../core/catalog';
import { Attempt, StudyGuide } from '../../core/models';
import { QuizService, formatDuration, scoreAttempt } from '../../core/quiz.service';
import { StorageService } from '../../core/storage.service';
import { StudyGuideService } from '../../core/study-guide.service';

@Component({
  selector: 'app-results',
  imports: [
    DatePipe,
    RouterLink,
    BadgeComponent,
    ButtonDirective,
    CardComponent,
    CardBodyComponent,
    CardHeaderComponent,
    ColComponent,
    ProgressComponent,
    ProgressBarComponent,
    RowComponent,
  ],
  templateUrl: './results.html',
})
export class Results {
  private readonly storage = inject(StorageService);
  private readonly guides = inject(StudyGuideService);
  private readonly quiz = inject(QuizService);
  private readonly router = inject(Router);

  /** Bound from the :attemptId route parameter. */
  readonly attemptId = input.required<string>();

  protected readonly skillsetLabel = skillsetLabel;
  protected readonly difficultyLabel = difficultyLabel;
  protected readonly formatDuration = formatDuration;

  protected readonly attempt = signal<Attempt | null>(null);
  protected readonly guide = signal<StudyGuide | null>(null);
  protected readonly copyState = signal<'idle' | 'copied' | 'failed'>('idle');
  protected readonly retaking = signal(false);

  protected readonly score = computed(() => {
    const attempt = this.attempt();
    return attempt ? scoreAttempt(attempt) : null;
  });

  /** Plain-language verdict shown next to the percentage. */
  protected readonly verdict = computed(() => {
    const percent = this.score()?.percent ?? 0;
    if (percent >= 85) return { label: 'Interview ready', color: 'success' };
    if (percent >= 70) return { label: 'Solid — polish the gaps', color: 'info' };
    if (percent >= 50) return { label: 'Getting there', color: 'warning' };
    return { label: 'Needs focused study', color: 'danger' };
  });

  /** Sub-topics the user got wrong — the most useful thing on this page. */
  protected readonly weakTopics = computed(() => {
    const attempt = this.attempt();
    if (!attempt) return [];
    const missed = new Map<string, number>();
    for (const question of attempt.questions) {
      if (attempt.answers[question.id] !== question.correctKey) {
        missed.set(question.subTopic, (missed.get(question.subTopic) ?? 0) + 1);
      }
    }
    return [...missed.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([topic, count]) => ({ topic, count }));
  });

  constructor() {
    effect(() => {
      const attempt = this.storage.getAttempt(this.attemptId());
      this.attempt.set(attempt);
      if (!attempt) return;
      void this.guides.forSkillset(attempt.skillset).then((g) => this.guide.set(g));
    });
  }

  protected chosenKey(question: Attempt['questions'][number]): string | null {
    return this.attempt()?.answers[question.id] ?? null;
  }

  protected isCorrect(question: Attempt['questions'][number]): boolean {
    return this.chosenKey(question) === question.correctKey;
  }

  protected optionState(
    question: Attempt['questions'][number],
    optionKey: string,
  ): 'correct' | 'wrong' | 'neutral' {
    if (optionKey === question.correctKey) return 'correct';
    if (optionKey === this.chosenKey(question)) return 'wrong';
    return 'neutral';
  }

  /**
   * "Download as PDF" is the browser's own print dialog with "Save as PDF"
   * selected. Fully client-side — no PDF library, no server, no cost.
   */
  protected downloadPdf(): void {
    window.print();
  }

  protected async copyResults(): Promise<void> {
    const text = this.buildPlainTextSummary();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      this.copyState.set('copied');
    } catch {
      this.copyState.set('failed');
    }
    setTimeout(() => this.copyState.set('idle'), 4000);
  }

  /** Start another quiz on the same skillset and difficulty. */
  protected async retake(): Promise<void> {
    const attempt = this.attempt();
    if (!attempt || this.retaking()) return;
    this.retaking.set(true);
    const result = await this.quiz.start(attempt.skillset, attempt.difficulty);
    this.retaking.set(false);
    await this.router.navigate(result.ok ? ['/quiz'] : ['/']);
  }

  private buildPlainTextSummary(): string {
    const attempt = this.attempt();
    const score = this.score();
    if (!attempt || !score) return '';

    const lines: string[] = [
      'Interview Ready — quiz results',
      `Skillset:   ${skillsetLabel(attempt.skillset)}`,
      `Difficulty: ${difficultyLabel(attempt.difficulty)}`,
      `Score:      ${score.correct}/${score.total} (${score.percent}%) — ${this.verdict().label}`,
      `Time used:  ${formatDuration(score.timeUsedSeconds)}`,
      `Date:       ${new Date(attempt.finishedAt ?? attempt.startedAt).toLocaleString()}`,
      '',
    ];

    const weak = this.weakTopics();
    if (weak.length) {
      lines.push('Topics to revisit:');
      for (const { topic, count } of weak) {
        lines.push(`  - ${topic} (${count} missed)`);
      }
      lines.push('');
    }

    lines.push('Question review:');
    attempt.questions.forEach((question, index) => {
      const chosen = this.chosenKey(question);
      const chosenText = chosen
        ? (question.options.find((o) => o.key === chosen)?.text ?? '')
        : '(not answered)';
      const correctText = question.options.find((o) => o.key === question.correctKey)?.text ?? '';
      lines.push(
        '',
        `${index + 1}. [${this.isCorrect(question) ? 'CORRECT' : 'INCORRECT'}] ${question.question}`,
        `   Your answer:    ${chosenText}`,
        `   Correct answer: ${correctText}`,
        `   Why:            ${question.explanation}`,
      );
    });

    return lines.join('\n');
  }
}
