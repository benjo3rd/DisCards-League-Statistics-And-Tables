import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

export const OWNER_ADMIN_EMAIL = 'benjaminclaveiii@gmail.com';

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
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export type CloudAuthUser = User;

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<User | null> {
  if (!supabase) {
    throw new Error('Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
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

export async function signInWithGoogle(): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  const redirectTo =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : undefined;

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) {
    throw new Error(error.message || 'Google sign-in failed.');
  }
}

export async function signOutUser(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(error.message || 'Sign-out failed.');
  }
}

export function onAuthChange(callback: (user: User | null) => void): () => void {
  if (!supabase) {
    callback(null);
    return () => {};
  }

  let active = true;

  void supabase.auth
    .getSession()
    .then(({ data }) => {
      if (active) callback(data.session?.user ?? null);
    })
    .catch(() => {
      if (active) callback(null);
    });

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    if (active) callback(session?.user ?? null);
  });

  return () => {
    active = false;
    subscription.unsubscribe();
  };
}

export async function checkIsAdminUser(user: User | null): Promise<boolean> {
  if (!user || !user.email || !supabase) return false;
  const email = user.email.trim().toLowerCase();
  const isVerified = Boolean(
    user.email_confirmed_at || user.confirmed_at || user.app_metadata?.provider === 'google'
  );
  if (!isVerified) return false;
  if (email === OWNER_ADMIN_EMAIL) return true;

  try {
    const { data, error } = await supabase
      .from('admins')
      .select('email')
      .eq('email', email)
      .maybeSingle();
    if (error) return false;
    return Boolean(data?.email);
  } catch {
    return false;
  }
}
