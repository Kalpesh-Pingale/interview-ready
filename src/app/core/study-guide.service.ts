import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SkillsetId, StudyGuide } from './models';

const GUIDES_URL = 'data/study-guides.json';

/**
 * Serves the per-skillset study guidelines shown after a quiz.
 *
 * These are cached LLM output ("Prompt B" in the brief), regenerated in batch
 * rather than per user — so this is a plain static JSON read.
 */
@Injectable({ providedIn: 'root' })
export class StudyGuideService {
  private readonly http = inject(HttpClient);

  private loading: Promise<StudyGuide[]> | null = null;
  private guides: StudyGuide[] = [];

  readonly loadError = signal<string | null>(null);

  async load(): Promise<StudyGuide[]> {
    this.loading ??= this.fetchGuides();
    return this.loading;
  }

  async forSkillset(skillset: SkillsetId): Promise<StudyGuide | null> {
    const guides = await this.load();
    return guides.find((g) => g.skillset === skillset) ?? null;
  }

  private async fetchGuides(): Promise<StudyGuide[]> {
    try {
      const data = await firstValueFrom(
        this.http.get<{ guides: StudyGuide[] }>(GUIDES_URL),
      );
      this.guides = data?.guides ?? [];
      this.loadError.set(null);
    } catch {
      this.guides = [];
      this.loadError.set('Study guidelines could not be loaded.');
      this.loading = null;
    }
    return this.guides;
  }
}
