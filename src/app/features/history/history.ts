import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  BadgeComponent,
  ButtonDirective,
  CardBodyComponent,
  CardComponent,
  CardHeaderComponent,
  ColComponent,
  RowComponent,
  TableDirective,
} from '@coreui/angular';
import { difficultyLabel, skillsetLabel } from '../../core/catalog';
import { Attempt } from '../../core/models';
import { formatDuration, scoreAttempt } from '../../core/quiz.service';
import { StorageService } from '../../core/storage.service';

interface HistoryRow {
  attempt: Attempt;
  correct: number;
  total: number;
  percent: number;
  timeUsed: string;
}

@Component({
  selector: 'app-history',
  imports: [
    DatePipe,
    RouterLink,
    BadgeComponent,
    ButtonDirective,
    CardComponent,
    CardBodyComponent,
    CardHeaderComponent,
    ColComponent,
    RowComponent,
    TableDirective,
  ],
  templateUrl: './history.html',
})
export class History {
  private readonly storage = inject(StorageService);

  protected readonly skillsetLabel = skillsetLabel;
  protected readonly difficultyLabel = difficultyLabel;

  protected readonly rows = signal<HistoryRow[]>(this.loadRows());
  protected readonly seenCount = signal(this.storage.getSeenIds().size);
  protected readonly confirmingReset = signal(false);
  protected readonly isPersistent = this.storage.isPersistent;

  protected readonly averagePercent = computed(() => {
    const rows = this.rows();
    if (!rows.length) return 0;
    return Math.round(rows.reduce((sum, r) => sum + r.percent, 0) / rows.length);
  });

  protected readonly bestPercent = computed(() =>
    this.rows().reduce((best, r) => Math.max(best, r.percent), 0),
  );

  protected badgeColor(percent: number): string {
    if (percent >= 85) return 'success';
    if (percent >= 70) return 'info';
    if (percent >= 50) return 'warning';
    return 'danger';
  }

  protected resetEverything(): void {
    this.storage.clearAll();
    this.rows.set([]);
    this.seenCount.set(0);
    this.confirmingReset.set(false);
  }

  private loadRows(): HistoryRow[] {
    return this.storage
      .getAttempts()
      .filter((attempt) => attempt.finishedAt !== null)
      .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
      .map((attempt) => {
        const score = scoreAttempt(attempt);
        return {
          attempt,
          correct: score.correct,
          total: score.total,
          percent: score.percent,
          timeUsed: formatDuration(score.timeUsedSeconds),
        };
      });
  }
}
