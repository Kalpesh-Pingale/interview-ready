import { Injectable, computed, signal } from '@angular/core';
import type { Session, SupabaseClient, User } from '@supabase/supabase-js';

/** Shape of the runtime file `auth-config.json`, served next to index.html. */
interface AuthConfig {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}

export type AuthResult = { ok: true } | { ok: false; message: string };

/**
 * Optional Google / email sign-in via Supabase.
 *
 * Accounts are deliberately optional. The app works fully signed out — progress
 * lives in localStorage exactly as before — and signing in only adds syncing
 * that progress across devices. If `auth-config.json` is missing or blank the
 * whole feature stays switched off and nothing in the UI breaks, which is also
 * what happens on a fresh clone before anyone has set Supabase up.
 *
 * The Supabase anon key is a public, publishable key: it is safe in the browser
 * because Row Level Security on the server decides what a user may read or
 * write. It is not a secret in the way an LLM provider key is, and no LLM key
 * ever reaches this file.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private client: SupabaseClient | null = null;
  private initialising: Promise<void> | null = null;

  private readonly userSignal = signal<User | null>(null);
  private readonly configuredSignal = signal(false);
  private readonly readySignal = signal(false);

  /** The signed-in user, or null when browsing as a guest. */
  readonly user = this.userSignal.asReadonly();

  /** False when no Supabase project is configured — sign-in UI stays hidden. */
  readonly isConfigured = this.configuredSignal.asReadonly();

  /** True once the stored session has been checked, so the UI can avoid flicker. */
  readonly isReady = this.readySignal.asReadonly();

  readonly isSignedIn = computed(() => this.userSignal() !== null);

  /** Best available display name — falls back to the email's local part. */
  readonly displayName = computed(() => {
    const user = this.userSignal();
    if (!user) return '';
    const metadata = user.user_metadata as { full_name?: string; name?: string } | undefined;
    return metadata?.full_name ?? metadata?.name ?? user.email?.split('@')[0] ?? 'Account';
  });

  readonly email = computed(() => this.userSignal()?.email ?? '');

  /** Loads config, creates the client and restores any existing session. Safe to call repeatedly. */
  async init(): Promise<void> {
    this.initialising ??= this.doInit();
    return this.initialising;
  }

  async signInWithGoogle(): Promise<AuthResult> {
    const client = await this.requireClient();
    if (!client) return notConfigured();

    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      // Come back to the account page, which reports the result.
      options: { redirectTo: `${window.location.origin}/account` },
    });

    // On success the browser navigates away, so reaching here means it failed.
    return error ? { ok: false, message: error.message } : { ok: true };
  }

  async signUpWithEmail(email: string, password: string): Promise<AuthResult> {
    const client = await this.requireClient();
    if (!client) return notConfigured();

    const { error } = await client.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/account` },
    });
    return error ? { ok: false, message: error.message } : { ok: true };
  }

  async signInWithEmail(email: string, password: string): Promise<AuthResult> {
    const client = await this.requireClient();
    if (!client) return notConfigured();

    const { error } = await client.auth.signInWithPassword({ email, password });
    return error ? { ok: false, message: error.message } : { ok: true };
  }

  async signOut(): Promise<void> {
    await this.client?.auth.signOut();
    this.userSignal.set(null);
  }

  /** The access token for authenticated calls, or null when signed out. */
  async accessToken(): Promise<string | null> {
    const { data } = (await this.client?.auth.getSession()) ?? { data: { session: null } };
    return (data.session as Session | null)?.access_token ?? null;
  }

  /** Exposed for the progress sync service; null when auth is not configured. */
  getClient(): SupabaseClient | null {
    return this.client;
  }

  private async doInit(): Promise<void> {
    try {
      const config = await this.fetchConfig();
      if (!config?.supabaseUrl || !config?.supabaseAnonKey) {
        // No project configured — guest-only mode. This is a supported state.
        this.readySignal.set(true);
        return;
      }

      // Imported lazily so the Supabase bundle is only downloaded when a
      // project is actually configured.
      const { createClient } = await import('@supabase/supabase-js');
      this.client = createClient(config.supabaseUrl, config.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      });
      this.configuredSignal.set(true);

      const { data } = await this.client.auth.getSession();
      this.userSignal.set(data.session?.user ?? null);

      this.client.auth.onAuthStateChange((_event, session) => {
        this.userSignal.set(session?.user ?? null);
      });
    } catch (error) {
      console.error('Auth initialisation failed; continuing as guest.', error);
    } finally {
      this.readySignal.set(true);
    }
  }

  private async fetchConfig(): Promise<AuthConfig | null> {
    try {
      const response = await fetch('auth-config.json', { cache: 'no-store' });
      if (!response.ok) return null;
      return (await response.json()) as AuthConfig;
    } catch {
      // Missing file is the normal case before Supabase is set up.
      return null;
    }
  }

  private async requireClient(): Promise<SupabaseClient | null> {
    await this.init();
    return this.client;
  }
}

function notConfigured(): AuthResult {
  return {
    ok: false,
    message: 'Sign-in is not configured for this deployment yet.',
  };
}
