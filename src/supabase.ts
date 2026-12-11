import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

export const isOfflineFileMode =
  typeof window !== 'undefined' && window.location.protocol === 'file:';

const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawSupabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isSupabaseConfigured =
  !isOfflineFileMode && isValidHttpUrl(rawSupabaseUrl) && rawSupabaseAnonKey.length > 0;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawSupabaseUrl, rawSupabaseAnonKey, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export type CloudAuthUser = User;

export interface AdminCheckResult {
  isAdmin: boolean;
  reason?: string;
}

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<User | null> {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  }
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new Error('Enter both email and password.');
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });
  if (error) {
    throw new Error(error.message || 'Invalid email or password.');
  }
  return data.user ?? null;
}

export async function signOutUser(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(error.message || 'Sign-out failed.');
  }
}

/**
 * Subscribes to Supabase Auth state changes.
 * Always defers callbacks onto the next macrotask so downstream Supabase DB/RPC
 * calls never deadlock against the internal Supabase v2 auth lock.
 */
export function onAuthChange(callback: (user: User | null) => void): () => void {
  if (!supabase) {
    callback(null);
    return () => {};
  }

  let active = true;
  let pendingTimer: number | null = null;

  const emit = (user: User | null) => {
    if (!active) return;
    if (pendingTimer !== null) window.clearTimeout(pendingTimer);
    pendingTimer = window.setTimeout(() => {
      pendingTimer = null;
      if (active) callback(user);
    }, 0);
  };

  void supabase.auth
    .getSession()
    .then(({ data }) => {
      emit(data.session?.user ?? null);
    })
    .catch(() => {
      emit(null);
    });

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    emit(session?.user ?? null);
  });

  return () => {
    active = false;
    if (pendingTimer !== null) window.clearTimeout(pendingTimer);
    subscription.unsubscribe();
  };
}

async function runAdminCheckOnce(user: User): Promise<AdminCheckResult> {
  if (!supabase) return { isAdmin: false, reason: 'Supabase is not configured.' };
  const email = (user.email ?? '').trim().toLowerCase();
  if (!email) return { isAdmin: false, reason: 'Signed-in account has no email address.' };

  // 1. Prefer the exact server-side RPC function enforced by Postgres RLS
  try {
    const { data: rpcOk, error: rpcErr } = await supabase.rpc('is_archive_admin');
    if (!rpcErr) {
      if (rpcOk === true) {
        return { isAdmin: true };
      }
      // RPC ran cleanly and returned false — explain why
      if (!user.email_confirmed_at && !user.confirmed_at) {
        return {
          isAdmin: false,
          reason:
            'Signed in, but this user is not confirmed in Supabase Auth. Confirm the user in Supabase -> Authentication -> Users.',
        };
      }
      return {
        isAdmin: false,
        reason:
          'Signed in, but this account is not listed in public.admins. Add it in Supabase SQL Editor.',
      };
    }

    // If the RPC function doesn't exist yet, fall back to querying public.admins directly
    const { data, error } = await supabase
      .from('admins')
      .select('email')
      .eq('email', email)
      .maybeSingle();

    if (error) {
      const msg = error.message || '';
      if (error.code === '42P01' || msg.includes('schema cache') || msg.includes('does not exist')) {
        return {
          isAdmin: false,
          reason:
            'Supabase tables are not initialized yet. Run supabase-schema.sql in your Supabase SQL Editor.',
        };
      }
      return {
        isAdmin: false,
        reason: `Could not verify owner access (${msg || error.code || 'unknown error'}).`,
      };
    }

    if (data?.email) {
      return { isAdmin: true };
    }

    return {
      isAdmin: false,
      reason:
        'Signed in, but this account is not listed in public.admins. Run supabase-schema.sql in Supabase SQL Editor.',
    };
  } catch (err) {
    return {
      isAdmin: false,
      reason: err instanceof Error ? err.message : 'Could not verify owner permissions.',
    };
  }
}

export async function verifyAdminUser(user: User | null): Promise<AdminCheckResult> {
  if (!user || !supabase) return { isAdmin: false };
  const first = await runAdminCheckOnce(user);
  if (first.isAdmin) return first;

  // Brief retry in case the freshly signed-in session token was still propagating
  await new Promise((resolve) => window.setTimeout(resolve, 200));
  return runAdminCheckOnce(user);
}

export async function checkIsAdminUser(user: User | null): Promise<boolean> {
  const res = await verifyAdminUser(user);
  return res.isAdmin;
}
