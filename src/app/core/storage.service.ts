import { Injectable } from '@angular/core';
import { Attempt } from './models';

const KEY_SEEN = 'qaip.v1.seen';
const KEY_ATTEMPTS = 'qaip.v1.attempts';
const KEY_ACTIVE = 'qaip.v1.active';

/** Keep localStorage bounded — it has a ~5 MB budget per origin. */
const MAX_STORED_ATTEMPTS = 20;
const MAX_SEEN_IDS = 5000;

/**
 * Everything the app remembers about a user lives here, in the browser only.
 * No accounts, no server, no personal data — per the Project Brief.
 *
 * Every read is defensive: a user can clear storage, run in private mode, or
 * arrive with data written by an older build. None of that may crash the app.
 */
@Injectable({ providedIn: 'root' })
export class StorageService {
  private readonly available = detectLocalStorage();

  /** True when progress can actually be persisted (false in some private modes). */
  get isPersistent(): boolean {
    return this.available;
  }

  // --- questions the user has already been served -------------------------

  getSeenIds(): Set<string> {
    return new Set(this.read<string[]>(KEY_SEEN, []));
  }

  markSeen(ids: string[]): void {
    if (!ids.length) return;
    const merged = [...this.read<string[]>(KEY_SEEN, []), ...ids];
    // De-duplicate, keeping the most recent occurrences at the end.
    const unique = [...new Set(merged)];
    this.write(KEY_SEEN, unique.slice(-MAX_SEEN_IDS));
  }

  /** Replaces the seen list wholesale — used by cross-device progress sync. */
  replaceSeen(ids: string[]): void {
    this.write(KEY_SEEN, [...new Set(ids)].slice(-MAX_SEEN_IDS));
  }

  clearSeen(): void {
    this.remove(KEY_SEEN);
  }

  // --- completed attempts --------------------------------------------------

  getAttempts(): Attempt[] {
    return this.read<Attempt[]>(KEY_ATTEMPTS, []).filter(isUsableAttempt);
  }

  getAttempt(id: string): Attempt | null {
    return this.getAttempts().find((a) => a.id === id) ?? null;
  }

  saveCompletedAttempt(attempt: Attempt): void {
    const kept = this.getAttempts().filter((a) => a.id !== attempt.id);
    kept.push(attempt);
    // Newest last; drop the oldest once we exceed the cap.
    this.write(KEY_ATTEMPTS, kept.slice(-MAX_STORED_ATTEMPTS));
  }

  /** Replaces stored attempts wholesale — used by cross-device progress sync. */
  replaceAttempts(attempts: Attempt[]): void {
    this.write(KEY_ATTEMPTS, attempts.filter(isUsableAttempt).slice(-MAX_STORED_ATTEMPTS));
  }

  clearAttempts(): void {
    this.remove(KEY_ATTEMPTS);
  }

  // --- the attempt currently in progress -----------------------------------

  /** Survives an accidental refresh or tab close mid-quiz. */
  getActiveAttempt(): Attempt | null {
    const attempt = this.read<Attempt | null>(KEY_ACTIVE, null);
    return attempt && isUsableAttempt(attempt) ? attempt : null;
  }

  saveActiveAttempt(attempt: Attempt): void {
    this.write(KEY_ACTIVE, attempt);
  }

  clearActiveAttempt(): void {
    this.remove(KEY_ACTIVE);
  }

  /** Wipes every trace of this user's progress. */
  clearAll(): void {
    this.clearSeen();
    this.clearAttempts();
    this.clearActiveAttempt();
  }

  // --- low level -----------------------------------------------------------

  private read<T>(key: string, fallback: T): T {
    if (!this.available) return fallback;
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      const parsed = JSON.parse(raw) as T;
      return parsed ?? fallback;
    } catch {
      // Corrupt or unreadable entry — drop it rather than breaking the app.
      this.remove(key);
      return fallback;
    }
  }

  private write(key: string, value: unknown): void {
    if (!this.available) return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Most likely the quota is full. Progress tracking is a nice-to-have,
      // so degrade silently rather than interrupting a quiz.
    }
  }

  private remove(key: string): void {
    if (!this.available) return;
    try {
      localStorage.removeItem(key);
    } catch {
      /* nothing useful to do */
    }
  }
}

function detectLocalStorage(): boolean {
  try {
    const probe = '__qaip_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

/** Guards against data written by an older, incompatible build. */
function isUsableAttempt(value: unknown): value is Attempt {
  const a = value as Attempt | null;
  return (
    !!a &&
    typeof a.id === 'string' &&
    Array.isArray(a.questions) &&
    a.questions.length > 0 &&
    typeof a.answers === 'object' &&
    a.answers !== null
  );
}
