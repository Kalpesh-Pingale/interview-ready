import { Component, computed, inject, signal } from '@angular/core';
import {
  ButtonDirective,
  CardBodyComponent,
  CardComponent,
  CardHeaderComponent,
  ColComponent,
  RowComponent,
  SpinnerComponent,
} from '@coreui/angular';
import { SKILLSETS, skillsetLabel } from '../../core/catalog';
import { SkillsetId, StudyGuide } from '../../core/models';
import { StudyGuideService } from '../../core/study-guide.service';

@Component({
  selector: 'app-guides',
  imports: [
    ButtonDirective,
    CardComponent,
    CardBodyComponent,
    CardHeaderComponent,
    ColComponent,
    RowComponent,
    SpinnerComponent,
  ],
  templateUrl: './guides.html',
})
export class Guides {
  private readonly service = inject(StudyGuideService);

  protected readonly skillsets = SKILLSETS;
  protected readonly skillsetLabel = skillsetLabel;

  protected readonly guides = signal<StudyGuide[] | null>(null);
  protected readonly loadError = this.service.loadError;
  protected readonly selected = signal<SkillsetId>('functional');

  protected readonly guide = computed(
    () => this.guides()?.find((g) => g.skillset === this.selected()) ?? null,
  );

  constructor() {
    void this.service.load().then((guides) => this.guides.set(guides));
  }
}
