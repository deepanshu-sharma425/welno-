import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { connectGoogle, hasGoogle } from '@/lib/account';
import { fail } from '@/lib/haptics';
import { space, useTheme } from '@/theme';
import { Button, T } from './ui';

/** Lets someone who signed up with a password use Google as well. */
export function ConnectGoogle() {
  const { colors } = useTheme();
  const { error } = useLocalSearchParams<{ error?: string }>();
  const [connected, setConnected] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(() => (error ? explain(error) : ''));

  useEffect(() => {
    let here = true;
    void hasGoogle().then((yes) => here && setConnected(yes));
    return () => void (here = false);
  }, []);

  const connect = async () => {
    setBusy(true);
    setProblem('');
    const found = await connectGoogle();
    if (found) {
      fail();
      setProblem(found);
    } else setConnected(await hasGoogle());
    setBusy(false);
  };

  if (connected === null) return null; // Not known yet, or offline.
  return (
    <View style={{ gap: space.md }}>
      {connected ? <T variant="small" color={colors.muted}>Google is connected, so you can log in with it.</T> : (
        <Button title={busy ? 'One moment' : 'Connect Google'} icon="logo-google" bg={colors.surface} disabled={busy} onPress={() => void connect()} />
      )}
      {problem !== '' && !connected && <T accessibilityRole="alert" accessibilityLiveRegion="polite" color={colors.error}>{problem}</T>}
    </View>
  );
}

const explain = (error: string) =>
  error === 'email_does_not_match' ? 'That Google account has a different email. Choose the one with the email above.'
    : error === 'account_already_linked_to_different_user' ? 'That Google account already has its own account here.'
    : 'Google wasn’t connected. Try again.';
