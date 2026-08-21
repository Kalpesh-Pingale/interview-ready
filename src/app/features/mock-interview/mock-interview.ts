import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  BadgeComponent,
  ButtonDirective,
  CardBodyComponent,
  CardComponent,
  CardHeaderComponent,
  ColComponent,
  FormControlDirective,
  FormSelectDirective,
  ProgressBarComponent,
  ProgressComponent,
  RowComponent,
  SpinnerComponent,
} from '@coreui/angular';
import { SKILLSETS, skillsetLabel } from '../../core/catalog';
import {
  AnswerEvaluation,
  EvaluatorService,
  InterviewQuestion,
} from '../../core/evaluator.service';
import { SkillsetId } from '../../core/models';

const MIN_ANSWER_LENGTH = 40;
const MAX_ANSWER_LENGTH = 6000;

@Component({
  selector: 'app-mock-interview',
  imports: [
    FormsModule,
    BadgeComponent,
    ButtonDirective,
    CardComponent,
    CardBodyComponent,
    CardHeaderComponent,
    ColComponent,
    FormControlDirective,
    FormSelectDirective,
    ProgressComponent,
    ProgressBarComponent,
    RowComponent,
    SpinnerComponent,
  ],
  templateUrl: './mock-interview.html',
})
export class MockInterview {
  private readonly evaluator = inject(EvaluatorService);

  protected readonly skillsets = SKILLSETS;
  protected readonly skillsetLabel = skillsetLabel;
  protected readonly minLength = MIN_ANSWER_LENGTH;
  protected readonly maxLength = MAX_ANSWER_LENGTH;
  protected readonly contentError = this.evaluator.contentError;

  protected readonly roles = signal<string[]>([]);
  protected readonly allQuestions = signal<InterviewQuestion[] | null>(null);

  protected readonly selectedSkillset = signal<SkillsetId>('functional');
  protected readonly selectedRole = signal('QA Engineer');
  protected readonly currentQuestion = signal<InterviewQuestion | null>(null);
  protected readonly answer = signal('');

  protected readonly evaluating = signal(false);
  protected readonly evaluation = signal<AnswerEvaluation | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly questionsForSkillset = computed(
    () => this.allQuestions()?.filter((q) => q.skillset === this.selectedSkillset()) ?? [],
  );

  protected readonly answerLength = computed(() => this.answer().trim().length);

  protected readonly canSubmit = computed(
    () =>
      !this.evaluating() &&
      !!this.currentQuestion() &&
      this.answerLength() >= MIN_ANSWER_LENGTH &&
      this.answerLength() <= MAX_ANSWER_LENGTH,
  );

  protected readonly scoreColor = computed(() => {
    const score = this.evaluation()?.score ?? 0;
    if (score >= 8) return 'success';
    if (score >= 6) return 'info';
    if (score >= 4) return 'warning';
    return 'danger';
  });

  constructor() {
    void this.evaluator.loadPractice().then((content) => {
      if (!content) return;
      this.roles.set(content.roles ?? []);
      this.allQuestions.set(content.interview_questions ?? []);
      this.pickQuestion();
    });
  }

  protected selectSkillset(id: SkillsetId): void {
    this.selectedSkillset.set(id);
    this.pickQuestion();
  }

  /** Picks a random question for the chosen skillset, avoiding an immediate repeat. */
  protected pickQuestion(): void {
    const pool = this.questionsForSkillset();
    if (!pool.length) {
      this.currentQuestion.set(null);
      return;
    }

    const currentId = this.currentQuestion()?.id;
    const choices = pool.length > 1 ? pool.filter((q) => q.id !== currentId) : pool;
    this.currentQuestion.set(choices[Math.floor(Math.random() * choices.length)]);
    this.reset();
  }

  protected reset(): void {
    this.answer.set('');
    this.evaluation.set(null);
    this.error.set(null);
  }

  protected async submit(): Promise<void> {
    const question = this.currentQuestion();
    if (!question || !this.canSubmit()) return;

    this.evaluating.set(true);
    this.error.set(null);
    this.evaluation.set(null);

    const result = await this.evaluator.evaluateAnswer({
      question: question.question,
      answer: this.answer().trim(),
      skillset: skillsetLabel(question.skillset),
      role: this.selectedRole(),
    });

    this.evaluating.set(false);

    if (result.ok) this.evaluation.set(result.evaluation);
    else this.error.set(result.message);
  }

  /** Uses the evaluator's follow-up as the next question to answer. */
  protected askFollowUp(): void {
    const followUp = this.evaluation()?.follow_up_question;
    const question = this.currentQuestion();
    if (!followUp || !question) return;

    this.currentQuestion.set({
      id: `${question.id}-followup-${Date.now()}`,
      skillset: question.skillset,
      question: followUp,
    });
    this.reset();
  }
}
