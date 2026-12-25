import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { AccountCard } from '@/components/AccountCard';
import { HeightDial, WeightDial } from '@/components/BodySize';
import { BmiCard } from '@/components/BmiCard';
import { StepsCard } from '@/components/StepsCard';
import { StreakCard } from '@/components/StreakCard';
import { Button, Card, IconButton, Screen, T } from '@/components/ui';
import { sync } from '@/lib/api';
import { number } from '@/lib/format';
import { fail, success } from '@/lib/haptics';
import { unsent, useStore } from '@/lib/store';
import { space, useTheme } from '@/theme';

export default function ProfileScreen() {
  const { colors } = useTheme();
  const sessions = useStore((s) => s.sessions);
  const goal = useStore((s) => s.profile.goal);
  const { width } = useWindowDimensions();
  const hours = sessions.reduce((n, s) => n + s.seconds, 0) / 3600;
  return (
    <Screen>
      <View style={styles.header}>
        <T variant="title" style={{ flex: 1 }}>Profile</T>
        <IconButton name="settings-outline" label="Settings" onPress={() => router.push('/settings')} />
      </View>
      <AccountCard />
      <View style={styles.stats}>
        {[[number(sessions.length), 'Workouts'], [number(hours, 1), 'Hours'], [number(sessions.reduce((n, s) => n + s.kcal, 0)), 'Kcal burned']].map(([value, label]) => (
          <Card key={label} style={styles.stat}>
            <T variant="title" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: Math.min(28, width / 14) * Math.min(5 / value.length, 1) }}>{value}</T>
            <T variant="small" color={colors.muted}>{label}</T>
          </Card>
        ))}
      </View>
      <StreakCard />
      <Button title="Personal records" icon="trophy" bg={colors.surface} onPress={() => router.push('/records')} />
      <WeightDial />
      <Button title="Weight progress and target" icon="trending-down" bg={colors.surface} onPress={() => router.push('/weight')} />
      <HeightDial />
      <BmiCard />
      <Button title={`Goal: ${goal.toLowerCase()}`} icon="flag" bg={colors.surface} onPress={() => router.push('/settings')} />
      <StepsCard />
      <Backup />
    </Screen>
  );
}

function Backup() {
  const { colors } = useTheme();
  const waiting = useStore(unsent);
  const expired = useStore((s) => s.account?.expired);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  if (!waiting || expired) return waiting ? null : <T variant="small" color={colors.muted}>Everything is backed up to your account.</T>;
  return (
    <Card style={{ gap: space.md }}>
      <T color={colors.muted}>
        {state === 'failed' ? 'Couldn’t back up. Check your connection. It will also retry by itself.' : 'Some changes aren’t backed up yet.'}
      </T>
      <Button title="Back up now" bg={colors.bg} disabled={state === 'busy'} onPress={async () => {
        setState('busy');
        const done = await sync();
        (done ? success : fail)();
        setState(done ? 'idle' : 'failed');
      }} />
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  stats: { flexDirection: 'row', gap: space.sm },
  stat: { flex: 1, padding: space.md },
});
