import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import {
  ButtonDirective,
  CardBodyComponent,
  CardComponent,
  CardHeaderComponent,
  ColComponent,
  FormControlDirective,
  RowComponent,
  SpinnerComponent,
} from '@coreui/angular';
import { AuthService } from '../../core/auth.service';
import { ProgressSyncService } from '../../core/progress-sync.service';

type Mode = 'sign-in' | 'sign-up';

@Component({
  selector: 'app-account',
  imports: [
    DatePipe,
    ButtonDirective,
    CardComponent,
    CardBodyComponent,
    CardHeaderComponent,
    ColComponent,
    FormControlDirective,
    RowComponent,
    SpinnerComponent,
  ],
  templateUrl: './account.html',
})
export class Account {
  private readonly auth = inject(AuthService);
  private readonly sync = inject(ProgressSyncService);

  protected readonly isConfigured = this.auth.isConfigured;
  protected readonly isReady = this.auth.isReady;
  protected readonly isSignedIn = this.auth.isSignedIn;
  protected readonly displayName = this.auth.displayName;
  protected readonly email = this.auth.email;

  protected readonly syncState = this.sync.state;
  protected readonly syncError = this.sync.error;
  protected readonly lastSyncedAt = this.sync.lastSyncedAt;

  protected readonly mode = signal<Mode>('sign-in');
  protected readonly emailInput = signal('');
  protected readonly passwordInput = signal('');
  protected readonly busy = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly canSubmit = computed(
    () =>
      !this.busy() &&
      this.emailInput().includes('@') &&
      this.passwordInput().length >= 8,
  );

  constructor() {
    void this.auth.init();
  }

  protected setMode(mode: Mode): void {
    this.mode.set(mode);
    this.message.set(null);
    this.errorMessage.set(null);
  }

  protected async signInWithGoogle(): Promise<void> {
    this.busy.set(true);
    this.errorMessage.set(null);
    const result = await this.auth.signInWithGoogle();
    this.busy.set(false);
    if (!result.ok) this.errorMessage.set(result.message);
  }

  protected async submitEmail(): Promise<void> {
    if (!this.canSubmit()) return;

    this.busy.set(true);
    this.message.set(null);
    this.errorMessage.set(null);

    const email = this.emailInput().trim();
    const password = this.passwordInput();

    const result =
      this.mode() === 'sign-up'
        ? await this.auth.signUpWithEmail(email, password)
        : await this.auth.signInWithEmail(email, password);

    this.busy.set(false);

    if (!result.ok) {
      this.errorMessage.set(result.message);
      return;
    }

    this.passwordInput.set('');
    if (this.mode() === 'sign-up') {
      this.message.set('Check your inbox for a confirmation link to finish signing up.');
    } else {
      void this.sync.syncNow();
    }
  }

  protected async syncNow(): Promise<void> {
    await this.sync.syncNow();
  }

  protected async signOut(): Promise<void> {
    await this.auth.signOut();
    this.message.set('Signed out. Your progress is still saved in this browser.');
  }
}
