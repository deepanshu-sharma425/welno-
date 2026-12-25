import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { logOut } from '@/lib/account';
import { fail } from '@/lib/haptics';
import { space } from '@/theme';
import { Button, T } from './ui';

/** Logs out, warning first if anything would be lost. The router then moves to the welcome screen by itself. */
export function LogOut({ bg }: { bg: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'unsaved' | 'offline'>('idle');
  const leave = async (force: boolean) => {
    setState('busy');
    const result = await logOut(force);
    if (result !== 'done') fail();
    setState(result === 'done' ? 'idle' : result);
  };
  return (
    <View style={{ gap: space.lg }}>
      {state === 'unsaved' && (
        <T accessibilityLiveRegion="polite">Some changes aren’t backed up. If you log out now, they’ll be deleted from this phone for good.</T>
      )}
      {state === 'offline' && <T accessibilityLiveRegion="polite">You need a connection to log out. Try again when you’re online.</T>}
      <View style={styles.actions}>
        <Button title={state === 'unsaved' ? 'Log out anyway' : state === 'busy' ? 'Logging out' : 'Log out'} bg={bg} disabled={state === 'busy'}
          icon={state === 'unsaved' ? undefined : 'log-out-outline'} style={styles.action} onPress={() => void leave(state === 'unsaved')} />
        {state === 'unsaved' && <Button title="Stay" style={styles.action} onPress={() => setState('idle')} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: space.sm },
  action: { flex: 1, paddingHorizontal: space.sm },
});
