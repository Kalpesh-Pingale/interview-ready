import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  BadgeComponent,
  ButtonDirective,
  CardBodyComponent,
  CardComponent,
  CardHeaderComponent,
  ColComponent,
  ModalBodyComponent,
  ModalComponent,
  ModalFooterComponent,
  ModalHeaderComponent,
  ModalTitleDirective,
  ProgressBarComponent,
  ProgressComponent,
  RowComponent,
} from '@coreui/angular';
import { difficultyLabel, skillsetLabel } from '../../core/catalog';
import { OptionKey } from '../../core/models';
import { QuizService } from '../../core/quiz.service';

@Component({
  selector: 'app-quiz',
  imports: [
    BadgeComponent,
    ButtonDirective,
    CardComponent,
    CardBodyComponent,
    CardHeaderComponent,
    ColComponent,
    ModalComponent,
    ModalHeaderComponent,
    ModalTitleDirective,
    ModalBodyComponent,
    ModalFooterComponent,
    ProgressComponent,
    ProgressBarComponent,
    RowComponent,
  ],
  templateUrl: './quiz.html',
})
export class Quiz {
  private readonly quiz = inject(QuizService);
  private readonly router = inject(Router);

  protected readonly attempt = this.quiz.attempt;
  protected readonly currentIndex = this.quiz.currentIndex;
  protected readonly currentQuestion = this.quiz.currentQuestion;
  protected readonly totalQuestions = this.quiz.totalQuestions;
  protected readonly answeredCount = this.quiz.answeredCount;
  protected readonly remainingLabel = this.quiz.remainingLabel;
  protected readonly isTimeCritical = this.quiz.isTimeCritical;

  protected readonly skillsetLabel = skillsetLabel;
  protected readonly difficultyLabel = difficultyLabel;

  protected readonly confirmingSubmit = signal(false);

  protected readonly progressPercent = computed(() => {
    const total = this.totalQuestions();
    return total ? Math.round((this.answeredCount() / total) * 100) : 0;
  });

  protected readonly unansweredCount = computed(
    () => this.totalQuestions() - this.answeredCount(),
  );

  /** Fraction of the 30 minutes still left, for the timer bar. */
  protected readonly timePercent = computed(() => {
    const attempt = this.attempt();
    if (!attempt) return 0;
    return Math.round((this.quiz.remainingSeconds() / attempt.durationSeconds) * 100);
  });

  constructor() {
    // Direct navigation to /quiz, or a page refresh, lands here with no attempt
    // in memory — pick up the one saved in localStorage, or go back to setup.
    if (!this.quiz.attempt() && !this.quiz.restoreActiveAttempt()) {
      void this.router.navigate(['/']);
    }

    // Fires for a manual submit and for the auto-submit at 00:00 alike.
    effect(() => {
      const finishedId = this.quiz.completedAttemptId();
      if (finishedId) void this.router.navigate(['/results', finishedId]);
    });
  }

  protected isSelected(questionId: string, key: OptionKey): boolean {
    return this.attempt()?.answers[questionId] === key;
  }

  protected isAnswered(index: number): boolean {
    const attempt = this.attempt();
    const question = attempt?.questions[index];
    return !!question && !!attempt?.answers[question.id];
  }

  protected isFlagged(index: number): boolean {
    const attempt = this.attempt();
    const question = attempt?.questions[index];
    return !!question && !!attempt?.flagged.includes(question.id);
  }

  protected currentIsFlagged(): boolean {
    const attempt = this.attempt();
    const question = this.currentQuestion();
    return !!attempt && !!question && attempt.flagged.includes(question.id);
  }

  protected select(questionId: string, key: OptionKey): void {
    // Clicking the chosen option again clears it — useful when guessing costs nothing.
    if (this.isSelected(questionId, key)) this.quiz.clearAnswer(questionId);
    else this.quiz.selectAnswer(questionId, key);
  }

  protected toggleFlag(): void {
    const question = this.currentQuestion();
    if (question) this.quiz.toggleFlag(question.id);
  }

  protected goTo(index: number): void {
    this.quiz.goTo(index);
  }

  protected next(): void {
    this.quiz.next();
  }

  protected previous(): void {
    this.quiz.previous();
  }

  protected submit(): void {
    this.quiz.submit('manual');
  }

  protected async abandon(): Promise<void> {
    this.quiz.abandon();
    await this.router.navigate(['/']);
  }
}
