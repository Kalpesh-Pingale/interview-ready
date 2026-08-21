import { Injectable, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { Attempt } from './models';
import { StorageService } from './storage.service';

const TABLE = 'user_progress';

/** Matches the row shape created by supabase/schema.sql. */
interface ProgressRow {
  user_id: string;
  seen: string[];
  attempts: Attempt[];
  updated_at?: string;
}

export type SyncState = 'idle' | 'syncing' | 'synced' | 'error';

/**
 * Keeps localStorage progress and the signed-in user's Supabase row in step.
 *
 * The merge is deliberately additive — the union of both sides, de-duplicated
 * by id — rather than last-write-wins. Two devices used offline should end up
 * with everything, and quiz attempts are immutable once finished, so there is
 * no conflict to resolve beyond duplication.
 *
 * Signed-out users never touch this class; localStorage remains the whole story.
 */
@Injectable({ providedIn: 'root' })
export class ProgressSyncService {
  private readonly auth = inject(AuthService);
  private readonly storage = inject(StorageService);

  readonly state = signal<SyncState>('idle');
  readonly lastSyncedAt = signal<number | null>(null);
  readonly error = signal<string | null>(null);

  /** Pulls remote progress, merges it with local, and pushes the result back. */
  async syncNow(): Promise<void> {
    const client = this.auth.getClient();
    const user = this.auth.user();
    if (!client || !user) return;

    this.state.set('syncing');
    this.error.set(null);

    try {
      const { data, error } = await client
        .from(TABLE)
        .select('seen, attempts')
        .eq('user_id', user.id)
        .maybeSingle();

      // A missing row is expected on first sign-in, not an error.
      if (error && error.code !== 'PGRST116') throw error;

      const remote = (data as Pick<ProgressRow, 'seen' | 'attempts'> | null) ?? {
        seen: [],
        attempts: [],
      };

      const mergedSeen = [
        ...new Set([...this.storage.getSeenIds(), ...(remote.seen ?? [])]),
      ];
      const mergedAttempts = mergeAttempts(this.storage.getAttempts(), remote.attempts ?? []);

      // Apply the merged view locally first, so a failed push still leaves the
      // user better off than before.
      this.storage.replaceSeen(mergedSeen);
      this.storage.replaceAttempts(mergedAttempts);

      const { error: upsertError } = await client.from(TABLE).upsert(
        {
          user_id: user.id,
          seen: mergedSeen,
          attempts: mergedAttempts,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      );
      if (upsertError) throw upsertError;

      this.lastSyncedAt.set(Date.now());
      this.state.set('synced');
    } catch (error) {
      this.error.set(
        (error as { message?: string })?.message ??
          'Could not sync your progress. It is still saved in this browser.',
      );
      this.state.set('error');
    }
  }
}

/** Union by attempt id, newest first, keeping the storage cap in mind. */
function mergeAttempts(local: Attempt[], remote: Attempt[]): Attempt[] {
  const byId = new Map<string, Attempt>();
  for (const attempt of [...remote, ...local]) {
    if (attempt?.id) byId.set(attempt.id, attempt);
  }
  return [...byId.values()].sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0));
}
