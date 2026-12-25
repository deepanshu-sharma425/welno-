import { expoClient, getSetCookie, storageAdapter } from '@better-auth/expo/client';
import { createAuthClient } from 'better-auth/react';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** The server: this site on the web, the dev server while developing, or the deployed address in a released app. */
function serverUrl() {
  if (Platform.OS === 'web') return typeof window === 'undefined' ? 'http://localhost:8081' : window.location.origin;
  if (__DEV__ && Constants.expoConfig?.hostUri) return `http://${Constants.expoConfig.hostUri}`;
  return (Constants.expoConfig?.extra?.router as { origin?: string } | undefined)?.origin || 'http://localhost:8081';
}

const storagePrefix = 'fitness';
export const authClient = createAuthClient({
  baseURL: serverUrl(),
  plugins: Platform.OS === 'web' ? [] : [expoClient({ scheme: 'fitnessapp', storagePrefix, storage: SecureStore })],
});

/** Browsers send the login cookie themselves. Phones keep it in secure storage and attach it here. */
export async function sessionHeaders(): Promise<Record<string, string>> {
  if (Platform.OS === 'web') return {};
  const cookie = await (authClient as unknown as { getCookie: () => string | Promise<string> }).getCookie();
  return cookie ? { Cookie: cookie } : {};
}

/** Saves the login in the link Google came back with. The client does this itself, unless the app was closed in between. */
export async function keepLogin(link: string) {
  const cookies = new URL(link).searchParams.get('cookie');
  if (!cookies) return;
  const [store, key] = [storageAdapter(SecureStore), `${storagePrefix}_cookie`];
  await store.setItemAsync(key, getSetCookie(cookies, (await store.getItemAsync(key)) ?? undefined));
}
