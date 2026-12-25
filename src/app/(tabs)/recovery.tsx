import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { ahead, RecoveryView, type When } from '@/components/RecoveryView';
import { Button, Screen, T } from '@/components/ui';
import { READY } from '@/lib/generate';
import { useNow } from '@/lib/hooks';
import { useStore } from '@/lib/store';
import { muscleNames, recovery } from '@/lib/training';
import { useTheme } from '@/theme';

const all = Object.keys(muscleNames).length;

export default function RecoveryScreen() {
  const { colors } = useTheme();
  const sessions = useStore((s) => s.sessions);
  const now = useNow(60_000);
  const [when, setWhen] = useState<When>('Now');
  const hours = ahead[when];
  const ready = useMemo(() => all - recovery(sessions, now + hours * 3_600_000).filter((r) => r.recovered < READY).length, [sessions, now, hours]);
  return (
    <Screen>
      <View>
        <T variant="title">Recovery</T>
        <T color={colors.muted}>{ready === all ? 'Every muscle' : `${ready} of ${all} muscles`} {hours ? `will be ready in ${hours} h` : `${ready === all ? 'is' : 'are'} ready to train`}</T>
      </View>
      <RecoveryView when={when} onWhen={setWhen} />
      <Button title="Build a workout from what’s ready" icon="flash" onPress={() => router.push('/generate')} />
    </Screen>
  );
}
