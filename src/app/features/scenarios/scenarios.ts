import { Component, computed, inject, signal } from '@angular/core';
import {
  BadgeComponent,
  ButtonDirective,
  CardBodyComponent,
  CardComponent,
  CardHeaderComponent,
  ColComponent,
  FormControlDirective,
  ProgressBarComponent,
  ProgressComponent,
  RowComponent,
  SpinnerComponent,
} from '@coreui/angular';
import { skillsetLabel } from '../../core/catalog';
import {
  EvaluatorService,
  PracticeScenario,
  ScenarioEvaluation,
} from '../../core/evaluator.service';

const MIN_RESPONSE_LENGTH = 60;
const MAX_RESPONSE_LENGTH = 6000;

@Component({
  selector: 'app-scenarios',
  imports: [
    BadgeComponent,
    ButtonDirective,
    CardComponent,
    CardBodyComponent,
    CardHeaderComponent,
    ColComponent,
    FormControlDirective,
    ProgressComponent,
    ProgressBarComponent,
    RowComponent,
    SpinnerComponent,
  ],
  templateUrl: './scenarios.html',
})
export class Scenarios {
  private readonly evaluator = inject(EvaluatorService);

  protected readonly skillsetLabel = skillsetLabel;
  protected readonly minLength = MIN_RESPONSE_LENGTH;
  protected readonly maxLength = MAX_RESPONSE_LENGTH;
  protected readonly contentError = this.evaluator.contentError;

  protected readonly scenarios = signal<PracticeScenario[] | null>(null);
  protected readonly selected = signal<PracticeScenario | null>(null);
  protected readonly response = signal('');

  protected readonly evaluating = signal(false);
  protected readonly evaluation = signal<ScenarioEvaluation | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly responseLength = computed(() => this.response().trim().length);

  protected readonly canSubmit = computed(
    () =>
      !this.evaluating() &&
      !!this.selected() &&
      this.responseLength() >= MIN_RESPONSE_LENGTH &&
      this.responseLength() <= MAX_RESPONSE_LENGTH,
  );

  protected readonly scoreColor = computed(() => {
    const score = this.evaluation()?.reasoning_score ?? 0;
    if (score >= 8) return 'success';
    if (score >= 6) return 'info';
    if (score >= 4) return 'warning';
    return 'danger';
  });

  constructor() {
    void this.evaluator.loadPractice().then((content) => {
      if (!content) return;
      const list = content.scenarios ?? [];
      this.scenarios.set(list);
      this.selected.set(list[0] ?? null);
    });
  }

  protected select(scenario: PracticeScenario): void {
    this.selected.set(scenario);
    this.reset();
  }

  protected reset(): void {
    this.response.set('');
    this.evaluation.set(null);
    this.error.set(null);
  }

  protected async submit(): Promise<void> {
    const scenario = this.selected();
    if (!scenario || !this.canSubmit()) return;

    this.evaluating.set(true);
    this.error.set(null);
    this.evaluation.set(null);

    const result = await this.evaluator.evaluateScenario({
      scenario: scenario.scenario,
      response: this.response().trim(),
    });

    this.evaluating.set(false);

    if (result.ok) this.evaluation.set(result.evaluation);
    else this.error.set(result.message);
  }
}
