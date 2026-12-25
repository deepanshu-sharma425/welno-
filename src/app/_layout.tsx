import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, usePathname } from 'expo-router';
import { addNetworkStateListener } from 'expo-network';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState, Platform, useColorScheme, View } from 'react-native';
import { Image } from 'expo-image';
import About from './about';
import Privacy from './privacy';
import { Opening } from '@/components/Opening';
import { backFromGoogle, checkSession, useOpening, wait } from '@/lib/account';
import { sync, syncNow } from '@/lib/api';
import { light } from '@/lib/device';
import { toLoad } from '@/lib/fonts';
import { restOver } from '@/lib/haptics';
import { setRestAlert, setTimerOnScreen } from '@/lib/rest-alert';
import { refreshSteps } from '@/lib/steps';
import { get, setRest, useStore } from '@/lib/store';
import { getTheme, ThemeContext } from '@/theme';

// Keeps the tabs underneath when a workout is opened from a link.
export const unstable_settings = { anchor: '(tabs)' };

/** Pages with nothing personal on them. The server can write these out in full, for visitors and checks that don't run JavaScript. */
const readable: Record<string, () => ReactNode> = { '/about': About, '/privacy': Privacy };

const never = () => () => {};

/** Ends each rest on time wherever the person is in the app, and keeps the notification in step with the timer. */
function useRestTimer() {
  const until = useStore((s) => s.active?.restUntil ?? null);
  const upNext = useStore((s) => s.active?.upNext);
  const alerts = useStore((s) => s.look.alerts);
  const path = usePathname();
  useEffect(() => setTimerOnScreen(path === '/session'), [path]);
  useEffect(() => setRestAlert(alerts ? until : null, upNext), [alerts, until, upNext]);
  useEffect(() => {
    if (until === null) return;
    const id = setTimeout(() => {
      // Timers stop while the phone is locked, so this can run late. The notification has already gone off by then.
      if (AppState.currentState === 'active' && Date.now() - until < 3000) restOver();
      setRest(null);
    }, Math.max(until - Date.now(), 0));
    return () => clearTimeout(id);
  }, [until]);
}

export default function RootLayout() {
  // On the web, wait for the browser: prerendered pages can't know what is saved on this device.
  const hydrated = useSyncExternalStore(never, () => true, () => false);
  const [loaded, error] = useFonts(toLoad());
  const systemDark = useColorScheme() === 'dark';
  const look = useStore((s) => s.look);
  const theme = getTheme(look, systemDark);
  const account = useStore((s) => s.account);
  const opening = useOpening();
  const path = usePathname();
  useRestTimer();
  const ready = useStore((s) => s.profile.ready);
  // With nobody logged in here, ask the server first: a Google login may have just come back.
  const [checked, setChecked] = useState(() => get().account !== null);

  useEffect(() => {
    void refreshSteps();
    const session = checkSession(backFromGoogle);
    void session.then(sync);
    // Don't keep a new visitor waiting on a slow connection. Someone back from Google is logging in, so never send them to the start.
    void Promise.race([session, wait(backFromGoogle ? 25_000 : 4_000)]).then(() => {
      if (backFromGoogle && !get().account && Platform.OS === 'web') window.location.replace('/account?failed=google');
      else setChecked(true);
    });
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background' && light) void Image.clearMemoryCache();
      if (next !== 'active') return;
      void refreshSteps();
      void sync();
    });
    // Gyms often have no signal, so send what was logged as soon as it comes back.
    let online = true;
    const network = addNetworkStateListener(({ isConnected, isInternetReachable }) => {
      const now = isConnected !== false && isInternetReachable !== false;
      if (now && !online) syncNow();
      online = now;
    });
    return () => {
      sub.remove();
      network.remove();
    };
  }, []);

  const { colors, isDark } = theme;
  const navigation = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, background: colors.bg, primary: colors.ink, text: colors.ink } };
  }, [colors, isDark]);

  if (!hydrated) {
    const Page = readable[path];
    return Page ? <Page /> : <View style={{ flex: 1 }} />;
  }
  const lettered = loaded || error !== null;
  if (!lettered || (!account && !checked)) {
    // Words shown before their font has loaded get cut off, so they wait for it.
    return <ThemeContext value={theme}><Opening text={lettered && (backFromGoogle || opening) ? 'Logging you in…' : undefined} /></ThemeContext>;
  }

  // Where to go once logged in. Without this, a new account would land on a page that is open to everyone, such as About.
  const inside = ready ? '(tabs)' : 'setup';
  return (
    <ThemeContext value={theme}>
      <ThemeProvider value={navigation}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={!account} redirectTo={inside}>
            <Stack.Screen name="welcome" />
          </Stack.Protected>
          <Stack.Protected guard={!account || !!account.expired} redirectTo={inside}>
            <Stack.Screen name="account" />
          </Stack.Protected>
          <Stack.Protected guard={!!account && !ready} redirectTo={account ? '(tabs)' : 'welcome'}>
            <Stack.Screen name="setup" />
          </Stack.Protected>
          <Stack.Protected guard={!!account && ready} redirectTo={account ? 'setup' : 'welcome'}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="weight" />
            <Stack.Screen name="weigh-ins" />
            <Stack.Screen name="records" />
            <Stack.Screen name="exercises" />
            <Stack.Screen name="exercise" />
            <Stack.Screen name="routine" />
            <Stack.Screen name="generate" />
            <Stack.Screen name="progress" />
            <Stack.Screen name="burn" />
            <Stack.Screen name="food/add" />
            <Stack.Screen name="food/amount" />
            <Stack.Screen name="food/create" />
            <Stack.Screen name="food/meals" />
            <Stack.Screen name="history/[id]" />
            <Stack.Screen name="session/index" options={{ gestureEnabled: false }} />
            <Stack.Screen name="workout/[id]" />
          </Stack.Protected>
        </Stack>
        {opening && <Opening text="Logging you in…" />}
      </ThemeProvider>
    </ThemeContext>
  );
}
