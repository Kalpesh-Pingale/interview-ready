import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  BadgeComponent,
  ButtonDirective,
  CardBodyComponent,
  CardComponent,
  CardHeaderComponent,
  ColComponent,
  RowComponent,
  SpinnerComponent,
} from '@coreui/angular';
import {
  DIFFICULTIES,
  QUIZ_QUESTION_COUNT,
  SKILLSETS,
  difficultyLabel,
  skillsetLabel,
} from '../../core/catalog';
import { Attempt, DifficultyId, SkillsetId } from '../../core/models';
import { QuestionPoolService } from '../../core/question-pool.service';
import { QuizService, formatDuration } from '../../core/quiz.service';
import { StorageService } from '../../core/storage.service';

@Component({
  selector: 'app-setup',
  imports: [
    BadgeComponent,
    ButtonDirective,
    CardComponent,
    CardBodyComponent,
    CardHeaderComponent,
    ColComponent,
    RowComponent,
    SpinnerComponent,
  ],
  templateUrl: './setup.html',
})
export class Setup {
  private readonly pool = inject(QuestionPoolService);
  private readonly quiz = inject(QuizService);
  private readonly storage = inject(StorageService);
  private readonly router = inject(Router);

  protected readonly skillsets = SKILLSETS;
  protected readonly difficulties = DIFFICULTIES;
  protected readonly quizSize = QUIZ_QUESTION_COUNT;
  protected readonly skillsetLabel = skillsetLabel;
  protected readonly difficultyLabel = difficultyLabel;

  protected readonly poolLoaded = this.pool.indexLoaded;
  protected readonly poolError = this.pool.loadError;

  protected readonly selectedSkillset = signal<SkillsetId | null>(null);
  protected readonly selectedDifficulty = signal<DifficultyId>('intermediate');
  protected readonly starting = signal(false);
  protected readonly startError = signal<string | null>(null);

  /** An unfinished quiz found in localStorage, offered for resume. */
  protected readonly resumable = signal<Attempt | null>(null);

  /** Recomputes as the index and then the chosen skillset's questions arrive. */
  protected readonly availability = computed(() => {
    this.pool.revision();
    const skillset = this.selectedSkillset();
    if (!skillset) return null;
    return this.pool.availabilityFor(
      skillset,
      this.selectedDifficulty(),
      this.storage.getSeenIds(),
    );
  });

  /** A skillset may hold fewer than 30 questions for a difficulty — that is fine. */
  protected readonly plannedQuestionCount = computed(() =>
    Math.min(QUIZ_QUESTION_COUNT, this.availability()?.total ?? 0),
  );

  protected readonly canStart = computed(
    () => !this.starting() && this.plannedQuestionCount() > 0,
  );

  constructor() {
    void this.pool.loadIndex();

    const saved = this.storage.getActiveAttempt();
    if (saved && Date.now() < saved.deadlineAt) {
      this.resumable.set(saved);
    } else if (saved) {
      // The clock ran out while the app was closed; do not offer a dead quiz.
      this.storage.clearActiveAttempt();
    }
  }

  protected selectSkillset(id: SkillsetId): void {
    this.selectedSkillset.set(id);
    this.startError.set(null);
    // Fetch this skillset's questions now: the user has committed to it, and
    // having them in memory makes the "not seen before" count exact and the
    // Start button instant.
    void this.pool.loadSkillset(id);
  }

  protected selectDifficulty(id: DifficultyId): void {
    this.selectedDifficulty.set(id);
    this.startError.set(null);
  }

  protected remainingLabelFor(attempt: Attempt): string {
    return formatDuration((attempt.deadlineAt - Date.now()) / 1000);
  }

  protected async resume(): Promise<void> {
    this.quiz.restoreActiveAttempt();
    await this.router.navigate(['/quiz']);
  }

  protected discardResumable(): void {
    this.storage.clearActiveAttempt();
    this.resumable.set(null);
  }

  protected async start(): Promise<void> {
    const skillset = this.selectedSkillset();
    if (!skillset || this.starting()) return;

    this.starting.set(true);
    this.startError.set(null);

    const result = await this.quiz.start(skillset, this.selectedDifficulty());
    this.starting.set(false);

    if (!result.ok) {
      this.startError.set(
        result.reason === 'empty-pool'
          ? 'No questions are available for that combination yet. Try another difficulty.'
          : 'The question pool could not be loaded. Check your connection and try again.',
      );
      return;
    }

    await this.router.navigate(['/quiz']);
  }
}
