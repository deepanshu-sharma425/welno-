import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNow } from '@/lib/hooks';
import { useStore } from '@/lib/store';
import { dayKey, gymWeek } from '@/lib/training';
import { makeStyles, space, useTheme } from '@/theme';
import { Card, T } from './ui';

const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function StreakCard() {
  const { colors } = useTheme();
  const dots = useDots();
  const sessions = useStore((s) => s.sessions);
  const target = useStore((s) => s.profile.gymDays);
  const todayKey = dayKey(useNow(60_000));
  const week = useMemo(() => gymWeek(sessions, target, new Date(`${todayKey}T12:00`)), [sessions, target, todayKey]);
  const left = target - week.done;

  return (
    <Card style={{ gap: space.lg }}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <T variant="small" color={colors.muted}>Streak</T>
          <T variant="title">{week.weeks} {week.weeks === 1 ? 'week' : 'weeks'}</T>
        </View>
        <T variant="label">{week.done} of {target} {target === 1 ? 'day' : 'days'}</T>
      </View>
      <View style={styles.row} accessible accessibilityLabel={`Trained on ${week.done} of ${target} planned days this week`}>
        {letters.map((letter, i) => (
          <View key={i} style={styles.day}>
            <View style={[dots.dot, week.days[i] && dots.trained, i === week.today && dots.today]} />
            <T variant="small" color={i === week.today ? colors.ink : colors.muted}>{letter}</T>
          </View>
        ))}
      </View>
      <T color={colors.muted}>
        {left <= 0 ? 'This week’s target is done. Anything more is a bonus.'
          : `${left} more ${left === 1 ? 'day' : 'days'} by Sunday ${week.weeks ? 'keeps your streak going' : 'starts your streak'}.`}
      </T>
    </Card>
  );
}

const useDots = makeStyles(({ colors }) => ({
  dot: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.bg, borderWidth: 2, borderColor: colors.bg },
  trained: { backgroundColor: colors.accent, borderColor: colors.accent },
  today: { borderColor: colors.ink },
}));
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  day: { flex: 1, alignItems: 'center', gap: space.xs },
});
