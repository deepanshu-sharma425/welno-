import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Field } from '@/components/Field';
import { Button, IconButton, PrivacyLink, Screen, Segments, T } from '@/components/ui';
import { logIn, logInWithGoogle, signUp } from '@/lib/account';
import { fail } from '@/lib/haptics';
import { get } from '@/lib/store';
import { makeStyles, radius, space, useTheme } from '@/theme';

const modes = ['Log in', 'Sign up'] as const;
const googleProblems: Record<string, string> = {
  account_not_linked: 'This email already has a password account. Log in with your password. You can then connect Google in Settings and use both.',
  access_denied: 'You cancelled the Google login. Try again, or use your email.',
};

export default function AccountScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const params = useLocalSearchParams<{ mode?: string; failed?: string; error?: string }>();
  const [mode, setMode] = useState<(typeof modes)[number]>(params.mode === 'signup' ? 'Sign up' : 'Log in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(() => get().account?.email ?? '');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() => {
    if (!params.failed && !params.error) return '';
    return googleProblems[params.error ?? ''] ?? 'Google login didn’t finish. It can stop if the page is reloaded. Tap Continue with Google to try again.';
  });
  const [again] = useState(() => get().account !== null);
  const joining = mode === 'Sign up';
  const close = () => (router.canGoBack() ? router.back() : router.replace(get().account ? '/profile' : '/welcome'));

  // The browser's Back button, pressed on Google's page, brings this page back just as it was left: busy.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const back = () => setBusy(false);
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

  const refuse = (problem: string) => {
    fail();
    setError(problem);
  };
  const run = async (task: () => Promise<string | null>, stay = false) => {
    setBusy(true);
    setError('');
    const problem = await task();
    if (problem) refuse(problem);
    // After a first login the router moves on by itself. Logging in again returns to where it started.
    else if (!stay && again) return close();
    if (problem) setBusy(false);
  };
  const submit = () => {
    if (busy) return;
    const address = email.trim();
    if (joining && !name.trim()) return refuse('Enter your name.');
    if (!/^\S+@\S+\.\S+$/.test(address)) return refuse('Check the email address.');
    if (joining && password.length < 8) return refuse('Use at least 8 characters for the password.');
    if (!password) return refuse('Enter your password.');
    void run(() => (joining ? signUp(name.trim(), address, password) : logIn(address, password)));
  };

  return (
    <Screen bottomInset>
      <IconButton name="close" label="Close" onPress={close} />
      <T variant="title">{joining ? 'Create your account' : 'Welcome back'}</T>
      <Segments options={modes} value={mode} onChange={(m) => {
        setMode(m);
        setError('');
      }} />
      <View style={{ gap: space.lg }}>
        {joining && <Field label="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" maxLength={60} />}
        <Field label="Email" value={email} onChangeText={setEmail} autoComplete="email" textContentType="emailAddress"
          keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
        <View>
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry={!visible} autoCapitalize="none"
            autoCorrect={false} autoComplete={joining ? 'new-password' : 'current-password'}
            textContentType={joining ? 'newPassword' : 'password'} maxLength={128} onSubmitEditing={submit}
            hint={joining ? 'At least 8 characters' : undefined} style={{ paddingRight: 60 }} />
          <View style={styles.eye}>
            <IconButton name={visible ? 'eye-off-outline' : 'eye-outline'} label={visible ? 'Hide password' : 'Show password'}
              onPress={() => setVisible((v) => !v)} />
          </View>
        </View>
      </View>
      {error !== '' && <T accessibilityRole="alert" accessibilityLiveRegion="polite" color={colors.onFill} style={styles.error}>{error}</T>}
      <Button title={busy ? 'One moment' : joining ? 'Create account' : 'Continue'} disabled={busy} onPress={submit} />
      <Button title="Continue with Google" icon="logo-google" bg={colors.surface} disabled={busy}
        onPress={() => void run(logInWithGoogle, Platform.OS === 'web')} />
      <PrivacyLink />
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  eye: { position: 'absolute', right: 4, top: 29 },
  error: { padding: space.lg, borderRadius: radius.md, backgroundColor: colors.light },
}));
