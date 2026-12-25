import { Platform } from 'react-native';
import { pull, sync } from './api';
import { authClient } from './auth-client';
import { clearAccountData, get, set, unsent, type Account } from './store';

type AuthError = { code?: string; message?: string; status?: number } | null | undefined;

const messages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'That email and password don’t match. If you signed up with Google, use that button.',
  USER_ALREADY_EXISTS: 'There’s already an account with this email. Log in instead.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'There’s already an account with this email. Log in instead.',
  INVALID_EMAIL: 'Check the email address.',
  PASSWORD_TOO_SHORT: 'Use at least 8 characters for the password.',
  PASSWORD_TOO_LONG: 'That password is too long.',
  PROVIDER_NOT_FOUND: 'Google login isn’t set up yet. Use an email and password for now.',
};
function explain(error: AuthError) {
  if (error?.status === 429) return 'Too many tries. Wait a few seconds and try again.';
  return messages[error?.code ?? ''] ?? 'Couldn’t reach the server. Check your connection and try again.';
}

/**
 * Opens an account on this phone. Its data is downloaded before the app lets the person in, so someone
 * returning goes straight to Home instead of through setup again.
 */
async function adopt({ id, name, email }: Account) {
  const before = get().account;
  if (before?.id === id) set({ account: { id, name, email } });
  // Never mix two people's workouts.
  else if (before) clearAccountData();
  await pull().catch(() => set({ needsPull: true }));
  set({ account: { id, name, email } });
  void sync();
}

/** Matches the app to the server's idea of who is logged in. Changes nothing when offline. */
export async function checkSession() {
  try {
    const { data, error } = await authClient.getSession();
    if (error) return;
    const { account } = get();
    if (data?.user) {
      if (account?.id !== data.user.id || account.expired) await adopt(data.user);
    } else if (account && !account.expired) set({ account: { ...account, expired: true } });
  } catch {
    // Offline. Try again next launch.
  }
}

/** Each of these returns a message to show, or null when it worked. */
export async function logIn(email: string, password: string) {
  return finish(() => authClient.signIn.email({ email, password }));
}
export async function signUp(name: string, email: string, password: string) {
  return finish(() => authClient.signUp.email({ name, email, password }));
}

async function finish(request: () => Promise<{ data: { user: Account } | null; error: AuthError }>) {
  try {
    const { data, error } = await request();
    if (error || !data) return explain(error);
    await adopt(data.user);
    return null;
  } catch {
    return explain(null);
  }
}

export async function logInWithGoogle() {
  try {
    const { error } = await authClient.signIn.social({ provider: 'google', callbackURL: '/', errorCallbackURL: '/account?failed=google' });
    if (error) return explain(error);
    if (Platform.OS === 'web') return null; // The page is on its way to Google.
    await checkSession();
    return get().account && !get().account?.expired ? null : 'Google login didn’t finish. Try again, or log in with your password.';
  } catch {
    return explain(null);
  }
}

/** Set force to log out even though some workouts haven't been backed up. */
export async function logOut(force = false): Promise<'done' | 'unsaved' | 'offline'> {
  if (!force && unsent(get()) && !(await sync())) return 'unsaved';
  try {
    const { error } = await authClient.signOut();
    if (error) return 'offline';
  } catch {
    return 'offline';
  }
  clearAccountData();
  return 'done';
}
